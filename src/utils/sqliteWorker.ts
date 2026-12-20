import sqlite3InitModule, {
  type Database,
  type SAHPoolUtil,
  type SqlValue,
  type Sqlite3Static,
} from '@sqlite.org/sqlite-wasm';
import { readOpfsDbFile, writeOpfsDbFile } from './opfsUtil';

export type WorkerRequest =
  | { id: number; type: 'init'; payload?: { useMemoryOnly?: boolean; initialDbBytes?: Uint8Array } }
  | { id: number; type: 'exec'; payload: { sql: string; bind?: SqlValue[] } }
  | { id: number; type: 'query'; payload: { sql: string; bind?: SqlValue[] } }
  | { id: number; type: 'runBatch'; payload: { statements: Array<{ sql: string; bind?: SqlValue[] }> } }
  | { id: number; type: 'exportDb' }
  | { id: number; type: 'importDb'; payload: { bytes: Uint8Array } };

export type WorkerResponse =
  | { id: number; ok: true; data: unknown }
  | { id: number; ok: false; error: string };

const SCHEMA_VERSION = 2;

const SCHEMA_SQL = `
  PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS patients (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    gender TEXT,
    age INTEGER,
    phone TEXT,
    pinyin TEXT,
    firstVisitDate TEXT,
    tags TEXT,
    allergies TEXT,
    address TEXT,
    createdAt INTEGER NOT NULL,
    updatedAt INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS visits (
    id TEXT PRIMARY KEY,
    patientId TEXT NOT NULL,
    patientName TEXT,
    date TEXT,
    visitType TEXT,
    payloadJson TEXT NOT NULL,
    advice TEXT,
    createdAt INTEGER NOT NULL,
    updatedAt INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_visits_patient ON visits(patientId);
  CREATE TABLE IF NOT EXISTS visit_images (
    id TEXT PRIMARY KEY,
    visitId TEXT NOT NULL REFERENCES visits(id) ON DELETE CASCADE,
    section TEXT NOT NULL DEFAULT 'legacy',
    sha256_hash TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    thumb_hash TEXT,
    file_size INTEGER,
    remote_url TEXT,
    sortOrder INTEGER NOT NULL DEFAULT 0,
    createdAt INTEGER
  );
  CREATE INDEX IF NOT EXISTS idx_visit_images_visit ON visit_images(visitId);
  CREATE INDEX IF NOT EXISTS idx_visit_images_hash ON visit_images(sha256_hash);
  CREATE TABLE IF NOT EXISTS custom_formulas (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    category TEXT,
    source TEXT,
    compositionJson TEXT,
    rawDosage TEXT,
    modernDosage TEXT,
    indication TEXT,
    usage TEXT,
    contraindication TEXT,
    originalText TEXT,
    isCustom INTEGER NOT NULL DEFAULT 1,
    createdAt INTEGER NOT NULL,
    updatedAt INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS formula_images (
    id TEXT PRIMARY KEY,
    formulaId TEXT NOT NULL REFERENCES custom_formulas(id) ON DELETE CASCADE,
    sha256_hash TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    thumb_hash TEXT,
    file_size INTEGER,
    remote_url TEXT,
    sortOrder INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX IF NOT EXISTS idx_formula_images_formula ON formula_images(formulaId);
  CREATE INDEX IF NOT EXISTS idx_formula_images_hash ON formula_images(sha256_hash);
  CREATE TABLE IF NOT EXISTS assets (
    sha256_hash TEXT PRIMARY KEY,
    mime_type TEXT NOT NULL,
    file_size INTEGER NOT NULL DEFAULT 0,
    thumb_hash TEXT,
    remote_url TEXT,
    createdAt INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS tombstones (
    id TEXT PRIMARY KEY,
    entityId TEXT,
    entityType TEXT NOT NULL,
    deletedAt INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS snapshots (
    id TEXT PRIMARY KEY,
    reason TEXT,
    patientCount INTEGER,
    visitCount INTEGER,
    imageCount INTEGER,
    formulaCount INTEGER,
    sizeBytes INTEGER,
    payloadJson TEXT NOT NULL,
    createdAt INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS meta (
    key TEXT PRIMARY KEY,
    valueJson TEXT NOT NULL
  );
`;

let sqlite3: Sqlite3Static | null = null;
let db: Database | null = null;
let sahPool: SAHPoolUtil | null = null;
let persistenceMode: 'sahpool' | 'opfs-file' | 'external-bytes' = 'opfs-file';
let lastMigratedFromVersion: number | undefined;

const getTableColumns = (targetDb: Database, tableName: string): Set<string> => {
  const cols = new Set<string>();
  targetDb.exec({
    sql: `PRAGMA table_info(${tableName})`,
    rowMode: 'object',
    callback: (row: Record<string, SqlValue>) => {
      if (typeof row.name === 'string') {
        cols.add(row.name);
      }
    },
  });
  return cols;
};

const ensureColumns = (
  targetDb: Database,
  tableName: string,
  columnDefs: Array<{ name: string; sqlType: string }>
) => {
  const existing = getTableColumns(targetDb, tableName);
  for (const col of columnDefs) {
    if (!existing.has(col.name)) {
      targetDb.exec(`ALTER TABLE ${tableName} ADD COLUMN ${col.name} ${col.sqlType};`);
    }
  }
};

const ensureSchemaAndMigrate = (
  targetDb: Database
): { schemaVersion: number; migratedFromVersion?: number } => {
  let prevVersion = 0;
  targetDb.exec({
    sql: `PRAGMA user_version`,
    rowMode: 'object',
    callback: (row: Record<string, SqlValue>) => {
      prevVersion = Number(row.user_version || 0);
    },
  });

  targetDb.exec(SCHEMA_SQL);

  // Idempotent migration v1 -> v2 (adds thumb_hash, file_size, remote_url to media link tables)
  if (prevVersion < SCHEMA_VERSION) {
    ensureColumns(targetDb, 'visit_images', [
      { name: 'thumb_hash', sqlType: 'TEXT' },
      { name: 'file_size', sqlType: 'INTEGER' },
      { name: 'remote_url', sqlType: 'TEXT' },
    ]);
    ensureColumns(targetDb, 'formula_images', [
      { name: 'thumb_hash', sqlType: 'TEXT' },
      { name: 'file_size', sqlType: 'INTEGER' },
      { name: 'remote_url', sqlType: 'TEXT' },
    ]);
  }

  targetDb.exec(`PRAGMA user_version = ${SCHEMA_VERSION};`);
  const migratedFromVersion =
    prevVersion > 0 && prevVersion < SCHEMA_VERSION ? prevVersion : undefined;
  return { schemaVersion: SCHEMA_VERSION, migratedFromVersion };
};

const exportCurrentBytes = (): Uint8Array => {
  if (!sqlite3 || !db) {
    throw new Error('SQLite 数据库尚未初始化');
  }
  const exported = sqlite3.capi.sqlite3_js_db_export(db);
  return new Uint8Array(exported);
};

const persistOpfsFileIfNeeded = async () => {
  if (persistenceMode !== 'opfs-file' || !sqlite3 || !db) return;
  const bytes = exportCurrentBytes();
  await writeOpfsDbFile(bytes);
};

const openWithBytes = (bytes?: Uint8Array): Database => {
  if (!sqlite3) {
    throw new Error('sqlite3 module not initialized');
  }
  const memDb = new sqlite3.oo1.DB(':memory:', 'ct');
  if (bytes && bytes.byteLength > 0) {
    const ptr = sqlite3.wasm.allocFromTypedArray(bytes);
    const flags =
      sqlite3.capi.SQLITE_DESERIALIZE_FREEONCLOSE |
      sqlite3.capi.SQLITE_DESERIALIZE_RESIZEABLE;
    const rc = sqlite3.capi.sqlite3_deserialize(
      memDb,
      'main',
      ptr,
      bytes.byteLength,
      bytes.byteLength,
      flags
    );
    if (rc !== 0) {
      memDb.close();
      throw new Error(`sqlite3_deserialize failed with code ${rc}`);
    }
  }
  const mig = ensureSchemaAndMigrate(memDb);
  lastMigratedFromVersion = mig.migratedFromVersion;
  return memDb;
};

const initDatabase = async (opts?: { useMemoryOnly?: boolean; initialDbBytes?: Uint8Array }) => {
  if (db) {
    return {
      persistenceMode,
      schemaVersion: SCHEMA_VERSION,
      migratedFromVersion: lastMigratedFromVersion,
    };
  }

  const initFn = sqlite3InitModule as unknown as (opts?: {
    print?: (msg: string) => void;
    printErr?: (msg: string) => void;
  }) => Promise<Sqlite3Static>;
  sqlite3 = await initFn({
    print: () => {},
    printErr: (msg: string) => console.warn('[sqlite-wasm]', msg),
  });

  if (opts?.useMemoryOnly) {
    persistenceMode = 'external-bytes';
    db = openWithBytes(opts.initialDbBytes);
    return {
      persistenceMode,
      schemaVersion: SCHEMA_VERSION,
      migratedFromVersion: lastMigratedFromVersion,
    };
  }

  // 1. 优先尝试无需 COOP/COEP 响应头的 OPFS SAH Pool VFS
  try {
    sahPool = await sqlite3.installOpfsSAHPoolVfs({
      name: 'muyuan_sahpool',
      directory: '/muyuan_sahpool',
      initialCapacity: 8,
      preserveOnInitFailure: true,
    });
    db = new sahPool.OpfsSAHPoolDb('/muyuan.db');
    persistenceMode = 'sahpool';
    const mig = ensureSchemaAndMigrate(db);
    lastMigratedFromVersion = mig.migratedFromVersion;
    return {
      persistenceMode,
      schemaVersion: SCHEMA_VERSION,
      migratedFromVersion: lastMigratedFromVersion,
    };
  } catch (sahErr) {
    console.warn('SAHPool VFS unavailable, falling back to OPFS file sync:', sahErr);
  }

  // 2. 降级方案：在 Worker 内运行 SQLite Wasm，并以原子文件方式持久化到 OPFS /muyuan_ehr/muyuan.db
  const existingBytes = await readOpfsDbFile();
  persistenceMode = 'opfs-file';
  db = openWithBytes(existingBytes || undefined);
  await persistOpfsFileIfNeeded();
  return {
    persistenceMode,
    schemaVersion: SCHEMA_VERSION,
    migratedFromVersion: lastMigratedFromVersion,
  };
};

const queryRows = (sql: string, bind?: SqlValue[]): Record<string, SqlValue>[] => {
  if (!db) throw new Error('SQLite 数据库未就绪');
  const rows: Record<string, SqlValue>[] = [];
  db.exec({
    sql,
    bind: bind && bind.length > 0 ? bind : undefined,
    rowMode: 'object',
    callback: (row: Record<string, SqlValue>) => {
      rows.push(row);
    },
  });
  return rows;
};

const workerPostMessage = (msg: WorkerResponse, transfer?: Transferable[]) => {
  const poster = self as unknown as {
    postMessage: (message: unknown, transfer?: Transferable[]) => void;
  };
  if (transfer && transfer.length > 0) {
    poster.postMessage(msg, transfer);
  } else {
    poster.postMessage(msg);
  }
};

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data;
  try {
    if (msg.type === 'init') {
      const info = await initDatabase(msg.payload);
      workerPostMessage({ id: msg.id, ok: true, data: info });
      return;
    }

    if (!db) {
      await initDatabase();
    }
    if (!db) {
      throw new Error('无法打开 SQLite 数据库');
    }

    if (msg.type === 'exec') {
      db.exec({
        sql: msg.payload.sql,
        bind: msg.payload.bind && msg.payload.bind.length > 0 ? msg.payload.bind : undefined,
      });
      await persistOpfsFileIfNeeded();
      workerPostMessage({ id: msg.id, ok: true, data: null });
      return;
    }

    if (msg.type === 'query') {
      const rows = queryRows(msg.payload.sql, msg.payload.bind);
      workerPostMessage({ id: msg.id, ok: true, data: rows });
      return;
    }

    if (msg.type === 'runBatch') {
      db.exec('BEGIN IMMEDIATE TRANSACTION;');
      try {
        for (const stmt of msg.payload.statements) {
          db.exec({
            sql: stmt.sql,
            bind: stmt.bind && stmt.bind.length > 0 ? stmt.bind : undefined,
          });
        }
        db.exec('COMMIT;');
      } catch (batchErr) {
        try {
          db.exec('ROLLBACK;');
        } catch {
          // ignore
        }
        throw batchErr;
      }
      await persistOpfsFileIfNeeded();
      workerPostMessage({ id: msg.id, ok: true, data: null });
      return;
    }

    if (msg.type === 'exportDb') {
      const bytes = exportCurrentBytes();
      workerPostMessage({ id: msg.id, ok: true, data: bytes }, [bytes.buffer]);
      return;
    }

    if (msg.type === 'importDb') {
      const incoming = msg.payload.bytes;
      if (persistenceMode === 'sahpool' && sahPool) {
        db.close();
        await sahPool.importDb('/muyuan.db', incoming);
        db = new sahPool.OpfsSAHPoolDb('/muyuan.db');
        const mig = ensureSchemaAndMigrate(db);
        lastMigratedFromVersion = mig.migratedFromVersion;
      } else {
        db.close();
        db = openWithBytes(incoming);
        await persistOpfsFileIfNeeded();
      }
      workerPostMessage({ id: msg.id, ok: true, data: true });
      return;
    }
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    workerPostMessage({ id: msg.id, ok: false, error });
  }
};
