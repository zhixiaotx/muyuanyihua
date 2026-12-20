import JSZip from 'jszip';
import type { SqlValue } from '@sqlite.org/sqlite-wasm';
import {
  CloudSyncConfig,
  FormulaTemplate,
  LocalSnapshot,
  Patient,
  SyncLogEntry,
  TombstoneRecord,
  VisitRecord,
} from '../types';
import { INITIAL_PATIENTS, INITIAL_VISITS } from '../mockData';
import { normalizeVisitRecord, toCleanExportVisit } from './exportImport';
import { countFormulaImages, normalizeFormulaTemplate } from './formulaImport';
import {
  blobToDataUrl,
  computeSha256Blob,
  dataUrlToBlob,
  extensionFromMime,
  sniffMimeFromBytes,
} from './hashUtil';
import {
  hasLegacyIndexedDbData,
  clearLegacyIndexedDbData,
  migrateIndexedDBToSqlite,
} from './migrate-indexed-to-sqlite';
import type { WorkerRequest, WorkerResponse } from './sqliteWorker';
import {
  DatabaseLoadResult,
  getDefaultSyncConfig,
  InitAdapterOptions,
  IStorageAdapter,
  MigrationStatus,
  StorageEngineId,
  StorageStats,
  WholeBundleImportResult,
} from './storageAdapter';

export interface AssetDriver {
  writeAsset(hash: string, mime: string, blob: Blob): Promise<void>;
  readAsset(hash: string, mime?: string): Promise<Blob | null>;
  deleteAsset(hash: string): Promise<void>;
  listAssets(): Promise<Array<{ name: string; hash: string; mime: string; size: number; blob: Blob }>>;
  // For Capacitor / memory-backed mode where SQLite bytes are persisted via native filesystem
  useExternalDbFile?: boolean;
  readDbBytes?: () => Promise<Uint8Array | null>;
  writeDbBytes?: (bytes: Uint8Array) => Promise<void>;
}

const MAX_SNAPSHOTS = 15;
const MAX_SYNC_LOGS = 40;

type WorkerCommand = WorkerRequest extends infer U
  ? U extends WorkerRequest
    ? Omit<U, 'id'>
    : never
  : never;

class SqliteWorkerClient {
  private worker: Worker;
  private nextId = 1;
  private pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();

  constructor() {
    this.worker = new Worker(new URL('./sqliteWorker.ts', import.meta.url), { type: 'module' });
    this.worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const msg = event.data;
      const entry = this.pending.get(msg.id);
      if (!entry) return;
      this.pending.delete(msg.id);
      if (msg.ok) {
        entry.resolve(msg.data);
      } else {
        entry.reject(new Error(msg.error || 'SQLite Worker 执行失败'));
      }
    };
    this.worker.onerror = (err) => {
      const error = new Error(err.message || 'SQLite Worker 异常');
      for (const [, entry] of this.pending) {
        entry.reject(error);
      }
      this.pending.clear();
    };
  }

  private call<T>(req: WorkerCommand): Promise<T> {
    const id = this.nextId++;
    return new Promise<T>((resolve, reject) => {
      this.pending.set(id, {
        resolve: resolve as (v: unknown) => void,
        reject,
      });
      this.worker.postMessage({ ...req, id } as WorkerRequest);
    });
  }

  init(payload?: { useMemoryOnly?: boolean; initialDbBytes?: Uint8Array }) {
    return this.call<{ persistenceMode: string; schemaVersion?: number; migratedFromVersion?: number }>({
      type: 'init',
      payload,
    });
  }

  exec(sql: string, bind?: SqlValue[]) {
    return this.call<null>({ type: 'exec', payload: { sql, bind } });
  }

  query<T = Record<string, SqlValue>>(sql: string, bind?: SqlValue[]) {
    return this.call<T[]>({ type: 'query', payload: { sql, bind } });
  }

  runBatch(statements: Array<{ sql: string; bind?: SqlValue[] }>) {
    return this.call<null>({ type: 'runBatch', payload: { statements } });
  }

  exportDb() {
    return this.call<Uint8Array>({ type: 'exportDb' });
  }

  importDb(bytes: Uint8Array) {
    return this.call<boolean>({ type: 'importDb', payload: { bytes } });
  }

  terminate() {
    this.worker.terminate();
    this.pending.clear();
  }
}

export abstract class SqliteAdapterCore implements IStorageAdapter {
  abstract readonly engineId: StorageEngineId;
  abstract readonly engineLabel: string;
  protected abstract readonly assetDriver: AssetDriver;

  private client: SqliteWorkerClient | null = null;
  private writeQueue: Promise<unknown> = Promise.resolve();
  private dataUrlCache = new Map<string, string>();
  private initialized = false;
  private migrationStatus: MigrationStatus = {
    performed: false,
    hasLegacyIndexedDb: false,
    legacyPatientCount: 0,
    legacyVisitCount: 0,
    legacyFormulaCount: 0,
  };

  private enqueueWrite<T>(task: () => Promise<T>): Promise<T> {
    const next = this.writeQueue.then(task, task);
    this.writeQueue = next.catch(() => {});
    return next;
  }

  private getClient(): SqliteWorkerClient {
    if (!this.client) {
      throw new Error('SQLite Worker 客户端未初始化');
    }
    return this.client;
  }

  private async syncExternalDbIfNeeded(): Promise<void> {
    if (this.assetDriver.useExternalDbFile && this.assetDriver.writeDbBytes) {
      const bytes = await this.getClient().exportDb();
      await this.assetDriver.writeDbBytes(bytes);
    }
  }

  async init(options?: InitAdapterOptions): Promise<void> {
    if (this.initialized) return;
    this.client = new SqliteWorkerClient();

    let initialDbBytes: Uint8Array | undefined;
    if (this.assetDriver.useExternalDbFile && this.assetDriver.readDbBytes) {
      initialDbBytes = (await this.assetDriver.readDbBytes()) || undefined;
    }

    await this.client.init({
      useMemoryOnly: Boolean(this.assetDriver.useExternalDbFile),
      initialDbBytes,
    });

    // 检查 SQLite 当前是否为空库，若为空库且存在旧 IndexedDB 数据，则自动执行平滑无损迁移
    const counts = await this.client.query<{ c: number }>(
      `SELECT (SELECT COUNT(*) FROM patients) + (SELECT COUNT(*) FROM visits) + (SELECT COUNT(*) FROM custom_formulas) AS c`
    );
    const currentRows = Number(counts[0]?.c || 0);
    const legacyInfo = await hasLegacyIndexedDbData();

    if (currentRows === 0 && legacyInfo.exists) {
      const res = await migrateIndexedDBToSqlite(
        {
          runBatch: async (statements) => {
            await this.getClient().runBatch(statements);
            await this.syncExternalDbIfNeeded();
          },
          writeAssetBlob: async (hash, mime, blob) => {
            await this.assetDriver.writeAsset(hash, mime, blob);
            this.dataUrlCache.set(hash, await blobToDataUrl(blob));
          },
        },
        options?.onMigrationProgress
      );

      this.migrationStatus = {
        performed: res.success,
        hasLegacyIndexedDb: legacyInfo.exists,
        legacyPatientCount: legacyInfo.patientCount,
        legacyVisitCount: legacyInfo.visitCount,
        legacyFormulaCount: legacyInfo.formulaCount,
        migratedAt: res.success ? Date.now() : undefined,
        lastMessage: res.success
          ? `已自动无损迁移 ${res.okCount} 条记录及 ${res.imageCount} 张图片至 SQLite`
          : res.errMsg,
      };
    } else {
      const migMeta = await this.getMeta<{ migratedAt?: number }>('migration_info');
      this.migrationStatus = {
        performed: Boolean(migMeta?.migratedAt),
        hasLegacyIndexedDb: legacyInfo.exists,
        legacyPatientCount: legacyInfo.patientCount,
        legacyVisitCount: legacyInfo.visitCount,
        legacyFormulaCount: legacyInfo.formulaCount,
        migratedAt: migMeta?.migratedAt,
      };
    }

    this.initialized = true;
  }

  private async resolveImageDataUrl(hash: string, mime?: string): Promise<string | null> {
    if (!hash) return null;
    const cached = this.dataUrlCache.get(hash);
    if (cached) return cached;
    const blob = await this.assetDriver.readAsset(hash, mime);
    if (!blob) return null;
    const dataUrl = await blobToDataUrl(blob);
    this.dataUrlCache.set(hash, dataUrl);
    return dataUrl;
  }

  private async storeDataUrlAsset(
    dataUrl: string
  ): Promise<{ hash: string; mime: string; size: number } | null> {
    if (!dataUrl || !dataUrl.startsWith('data:')) return null;
    const blob = await dataUrlToBlob(dataUrl);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const hash = await computeSha256Blob(blob);
    const mime = sniffMimeFromBytes(bytes, `asset.${extensionFromMime(blob.type)}`) || blob.type || 'image/jpeg';
    await this.assetDriver.writeAsset(hash, mime, blob);
    if (!this.dataUrlCache.has(hash)) {
      this.dataUrlCache.set(hash, dataUrl);
    }
    return { hash, mime, size: blob.size };
  }

  private async getMeta<T>(key: string): Promise<T | null> {
    const rows = await this.getClient().query<{ valueJson: string }>(
      `SELECT valueJson FROM meta WHERE key = ?`,
      [key]
    );
    if (!rows.length || !rows[0].valueJson) return null;
    try {
      return JSON.parse(rows[0].valueJson) as T;
    } catch {
      return null;
    }
  }

  private async putMeta(key: string, value: unknown): Promise<void> {
    await this.enqueueWrite(async () => {
      await this.getClient().exec(
        `INSERT OR REPLACE INTO meta (key, valueJson) VALUES (?, ?)`,
        [key, JSON.stringify(value)]
      );
      await this.syncExternalDbIfNeeded();
    });
  }

  async listPatients(): Promise<Patient[]> {
    const rows = await this.getClient().query<{
      id: string;
      name: string;
      gender: string;
      age: number;
      phone: string;
      pinyin: string;
      firstVisitDate: string;
      tags: string;
      allergies: string;
      address: string;
      createdAt: number;
      updatedAt: number;
    }>(`SELECT * FROM patients ORDER BY updatedAt DESC`);

    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      gender: (r.gender === '男' ? '男' : '女') as '男' | '女',
      age: r.age ?? 40,
      phone: r.phone || '',
      pinyin: r.pinyin || '',
      firstVisitDate: r.firstVisitDate || '',
      tags: (() => {
        try {
          const arr = JSON.parse(r.tags || '[]');
          return Array.isArray(arr) ? arr : [];
        } catch {
          return [];
        }
      })(),
      allergies: r.allergies || undefined,
      address: r.address || undefined,
      createdAt: Number(r.createdAt || 0),
      updatedAt: Number(r.updatedAt || 0),
    }));
  }

  async getPatient(id: string): Promise<Patient | null> {
    const all = await this.listPatients();
    return all.find((p) => p.id === id) || null;
  }

  async savePatient(p: Patient): Promise<void> {
    const now = Date.now();
    await this.enqueueWrite(async () => {
      await this.getClient().exec(
        `INSERT OR REPLACE INTO patients
          (id, name, gender, age, phone, pinyin, firstVisitDate, tags, allergies, address, createdAt, updatedAt)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          p.id,
          p.name,
          p.gender || '女',
          p.age ?? 40,
          p.phone || '',
          p.pinyin || '',
          p.firstVisitDate || '',
          JSON.stringify(p.tags || []),
          p.allergies || '',
          p.address || '',
          p.createdAt ?? now,
          p.updatedAt ?? now,
        ]
      );
      await this.syncExternalDbIfNeeded();
    });
  }

  async deletePatient(id: string): Promise<void> {
    await this.enqueueWrite(async () => {
      await this.getClient().runBatch([
        { sql: `DELETE FROM visits WHERE patientId = ?`, bind: [id] },
        { sql: `DELETE FROM patients WHERE id = ?`, bind: [id] },
      ]);
      await this.pruneOrphanAssets();
      await this.syncExternalDbIfNeeded();
    });
  }

  async listVisits(patientId?: string): Promise<VisitRecord[]> {
    const rows = await this.getClient().query<{
      id: string;
      payloadJson: string;
      advice: string;
      createdAt: number;
      updatedAt: number;
    }>(
      patientId
        ? `SELECT id, payloadJson, advice, createdAt, updatedAt FROM visits WHERE patientId = ? ORDER BY updatedAt DESC`
        : `SELECT id, payloadJson, advice, createdAt, updatedAt FROM visits ORDER BY updatedAt DESC`,
      patientId ? [patientId] : undefined
    );

    const imgRows = await this.getClient().query<{
      visitId: string;
      section: string;
      sha256_hash: string;
      mime_type: string;
      sortOrder: number;
    }>(
      patientId
        ? `SELECT visitId, section, sha256_hash, mime_type, sortOrder FROM visit_images WHERE visitId IN (SELECT id FROM visits WHERE patientId = ?) ORDER BY sortOrder ASC`
        : `SELECT visitId, section, sha256_hash, mime_type, sortOrder FROM visit_images ORDER BY sortOrder ASC`,
      patientId ? [patientId] : undefined
    );

    const imagesByVisit = new Map<
      string,
      Array<{ section: string; hash: string; mime: string }>
    >();
    for (const r of imgRows) {
      const list = imagesByVisit.get(r.visitId) || [];
      list.push({ section: r.section || 'legacy', hash: r.sha256_hash, mime: r.mime_type });
      imagesByVisit.set(r.visitId, list);
    }

    const hydrated: VisitRecord[] = [];
    for (const row of rows) {
      let base: Partial<VisitRecord> = {};
      try {
        base = JSON.parse(row.payloadJson || '{}') as Partial<VisitRecord>;
      } catch {
        base = {};
      }

      const refs = imagesByVisit.get(row.id) || [];
      const exam: string[] = [];
      const diagnosis: string[] = [];
      const prescription: string[] = [];
      const legacy: string[] = [];

      for (const ref of refs) {
        const dataUrl = await this.resolveImageDataUrl(ref.hash, ref.mime);
        if (!dataUrl) continue;
        if (ref.section === 'exam') exam.push(dataUrl);
        else if (ref.section === 'diagnosis') diagnosis.push(dataUrl);
        else if (ref.section === 'prescription') prescription.push(dataUrl);
        else legacy.push(dataUrl);
      }

      const allImgs = [...exam, ...diagnosis, ...prescription, ...legacy];
      hydrated.push(
        normalizeVisitRecord({
          ...base,
          id: row.id,
          advice: base.advice ?? row.advice ?? '',
          createdAt: Number(base.createdAt ?? row.createdAt ?? 0),
          updatedAt: Number(base.updatedAt ?? row.updatedAt ?? 0),
          images: allImgs,
          sectionImages:
            exam.length + diagnosis.length + prescription.length > 0
              ? { exam, diagnosis, prescription }
              : undefined,
        } as VisitRecord)
      );
    }

    return hydrated;
  }

  private async buildSaveVisitStatements(
    visit: VisitRecord
  ): Promise<Array<{ sql: string; bind?: SqlValue[] }>> {
    const normalized = normalizeVisitRecord(visit);
    const clean = toCleanExportVisit(normalized);
    const now = Date.now();
    const statements: Array<{ sql: string; bind?: SqlValue[] }> = [];

    const imgEntries: Array<{ section: string; hash: string; mime: string; size: number; order: number }> = [];
    const sec = normalized.sectionImages;
    if (sec && ((sec.exam?.length || 0) + (sec.diagnosis?.length || 0) + (sec.prescription?.length || 0) > 0)) {
      let order = 0;
      for (const u of sec.exam || []) {
        const saved = await this.storeDataUrlAsset(u);
        if (saved) imgEntries.push({ section: 'exam', ...saved, order: order++ });
      }
      for (const u of sec.diagnosis || []) {
        const saved = await this.storeDataUrlAsset(u);
        if (saved) imgEntries.push({ section: 'diagnosis', ...saved, order: order++ });
      }
      for (const u of sec.prescription || []) {
        const saved = await this.storeDataUrlAsset(u);
        if (saved) imgEntries.push({ section: 'prescription', ...saved, order: order++ });
      }
    } else if (normalized.images && normalized.images.length > 0) {
      let order = 0;
      for (const u of normalized.images) {
        const saved = await this.storeDataUrlAsset(u);
        if (saved) imgEntries.push({ section: 'legacy', ...saved, order: order++ });
      }
    }

    const metaPayload = {
      ...clean,
      images: undefined,
      sectionImages: undefined,
    };

    statements.push({
      sql: `INSERT OR REPLACE INTO visits
        (id, patientId, patientName, date, visitType, payloadJson, advice, createdAt, updatedAt)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      bind: [
        normalized.id,
        normalized.patientId,
        normalized.patientName || '',
        normalized.date || '',
        normalized.visitType || '复诊',
        JSON.stringify(metaPayload),
        normalized.advice || '',
        normalized.createdAt ?? now,
        normalized.updatedAt ?? now,
      ],
    });

    statements.push({ sql: `DELETE FROM visit_images WHERE visitId = ?`, bind: [normalized.id] });
    for (const img of imgEntries) {
      statements.push({
        sql: `INSERT OR IGNORE INTO assets (sha256_hash, mime_type, file_size, createdAt) VALUES (?, ?, ?, ?)`,
        bind: [img.hash, img.mime, img.size, now],
      });
      statements.push({
        sql: `INSERT INTO visit_images (id, visitId, section, sha256_hash, mime_type, file_size, sortOrder, createdAt)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        bind: [
          `${normalized.id}_${img.section}_${img.order}`,
          normalized.id,
          img.section,
          img.hash,
          img.mime,
          img.size,
          img.order,
          now,
        ],
      });
    }

    return statements;
  }

  async saveVisit(v: VisitRecord): Promise<void> {
    const stmts = await this.buildSaveVisitStatements(v);
    await this.enqueueWrite(async () => {
      await this.getClient().runBatch(stmts);
      await this.syncExternalDbIfNeeded();
    });
  }

  async deleteVisit(id: string): Promise<void> {
    await this.enqueueWrite(async () => {
      await this.getClient().exec(`DELETE FROM visits WHERE id = ?`, [id]);
      await this.pruneOrphanAssets();
      await this.syncExternalDbIfNeeded();
    });
  }

  async listCustomFormulas(): Promise<FormulaTemplate[]> {
    const rows = await this.getClient().query<{
      id: string;
      name: string;
      category: string;
      source: string;
      compositionJson: string;
      rawDosage: string;
      modernDosage: string;
      indication: string;
      usage: string;
      contraindication: string;
      originalText: string;
      isCustom: number;
      createdAt: number;
      updatedAt: number;
    }>(`SELECT * FROM custom_formulas ORDER BY updatedAt DESC`);

    const imgRows = await this.getClient().query<{
      formulaId: string;
      sha256_hash: string;
      mime_type: string;
      sortOrder: number;
    }>(`SELECT formulaId, sha256_hash, mime_type, sortOrder FROM formula_images ORDER BY sortOrder ASC`);

    const imgsByFormula = new Map<string, Array<{ hash: string; mime: string }>>();
    for (const r of imgRows) {
      const list = imgsByFormula.get(r.formulaId) || [];
      list.push({ hash: r.sha256_hash, mime: r.mime_type });
      imgsByFormula.set(r.formulaId, list);
    }

    const hydrated: FormulaTemplate[] = [];
    for (let idx = 0; idx < rows.length; idx++) {
      const r = rows[idx];
      const refs = imgsByFormula.get(r.id) || [];
      const imgs: string[] = [];
      for (const ref of refs) {
        const u = await this.resolveImageDataUrl(ref.hash, ref.mime);
        if (u) imgs.push(u);
      }

      hydrated.push(
        normalizeFormulaTemplate(
          {
            id: r.id,
            name: r.name,
            category: r.category || '自拟方',
            source: r.source || '自拟/导入',
            composition: (() => {
              try {
                const parsed = JSON.parse(r.compositionJson || '[]');
                return Array.isArray(parsed) ? parsed : [];
              } catch {
                return [];
              }
            })(),
            rawDosage: r.rawDosage || undefined,
            modernDosage: r.modernDosage || undefined,
            indication: r.indication || '',
            usage: r.usage || undefined,
            contraindication: r.contraindication || undefined,
            originalText: r.originalText || undefined,
            isCustom: Boolean(r.isCustom),
            images: imgs,
            createdAt: Number(r.createdAt || 0),
            updatedAt: Number(r.updatedAt || 0),
          },
          idx
        )
      );
    }

    return hydrated;
  }

  private async buildSaveFormulaStatements(
    f: FormulaTemplate,
    idx = 0
  ): Promise<Array<{ sql: string; bind?: SqlValue[] }>> {
    const normalized = normalizeFormulaTemplate(f, idx);
    const now = Date.now();
    const statements: Array<{ sql: string; bind?: SqlValue[] }> = [];

    statements.push({
      sql: `INSERT OR REPLACE INTO custom_formulas
        (id, name, category, source, compositionJson, rawDosage, modernDosage, indication, usage, contraindication, originalText, isCustom, createdAt, updatedAt)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      bind: [
        normalized.id,
        normalized.name,
        normalized.category || '自拟方',
        normalized.source || '自拟/导入',
        JSON.stringify(normalized.composition || []),
        normalized.rawDosage || '',
        normalized.modernDosage || '',
        normalized.indication || '',
        normalized.usage || '',
        normalized.contraindication || '',
        normalized.originalText || '',
        normalized.isCustom !== false ? 1 : 0,
        normalized.createdAt ?? now,
        normalized.updatedAt ?? now,
      ],
    });

    statements.push({ sql: `DELETE FROM formula_images WHERE formulaId = ?`, bind: [normalized.id] });
    const imgs = normalized.images || [];
    for (let i = 0; i < imgs.length; i++) {
      const saved = await this.storeDataUrlAsset(imgs[i]);
      if (!saved) continue;
      statements.push({
        sql: `INSERT OR IGNORE INTO assets (sha256_hash, mime_type, file_size, createdAt) VALUES (?, ?, ?, ?)`,
        bind: [saved.hash, saved.mime, saved.size, now],
      });
      statements.push({
        sql: `INSERT INTO formula_images (id, formulaId, sha256_hash, mime_type, file_size, sortOrder)
              VALUES (?, ?, ?, ?, ?, ?)`,
        bind: [`${normalized.id}_img_${i}`, normalized.id, saved.hash, saved.mime, saved.size, i],
      });
    }

    return statements;
  }

  async saveFormula(f: FormulaTemplate): Promise<void> {
    const stmts = await this.buildSaveFormulaStatements(f, 0);
    await this.enqueueWrite(async () => {
      await this.getClient().runBatch(stmts);
      await this.syncExternalDbIfNeeded();
    });
  }

  async deleteFormula(id: string): Promise<void> {
    await this.enqueueWrite(async () => {
      await this.getClient().exec(`DELETE FROM custom_formulas WHERE id = ?`, [id]);
      await this.pruneOrphanAssets();
      await this.syncExternalDbIfNeeded();
    });
  }

  async saveImageBlob(blob: Blob): Promise<{ hash: string; mime: string }> {
    const hash = await computeSha256Blob(blob);
    const mime = blob.type || 'image/jpeg';
    await this.assetDriver.writeAsset(hash, mime, blob);
    this.dataUrlCache.set(hash, await blobToDataUrl(blob));
    return { hash, mime };
  }

  async getImageBlob(hash: string, mime?: string): Promise<Blob | null> {
    return this.assetDriver.readAsset(hash, mime);
  }

  async getImageDataUrl(hash: string, mime?: string): Promise<string | null> {
    return this.resolveImageDataUrl(hash, mime);
  }

  async deleteImage(hash: string): Promise<void> {
    this.dataUrlCache.delete(hash);
    await this.assetDriver.deleteAsset(hash);
  }

  private async pruneOrphanAssets(): Promise<void> {
    try {
      const referenced = new Set<string>();
      const vImgs = await this.getClient().query<{ sha256_hash: string }>(
        `SELECT DISTINCT sha256_hash FROM visit_images`
      );
      const fImgs = await this.getClient().query<{ sha256_hash: string }>(
        `SELECT DISTINCT sha256_hash FROM formula_images`
      );
      for (const r of vImgs) referenced.add(r.sha256_hash);
      for (const r of fImgs) referenced.add(r.sha256_hash);

      const files = await this.assetDriver.listAssets();
      for (const file of files) {
        if (!referenced.has(file.hash)) {
          this.dataUrlCache.delete(file.hash);
          await this.assetDriver.deleteAsset(file.hash);
        }
      }
    } catch {
      // ignore cleanup failures
    }
  }

  async loadAll(): Promise<DatabaseLoadResult> {
    const initializedFlag = await this.getMeta<boolean>('initialized_v1');
    const [patients, visits, customFormulas, tombRows] = await Promise.all([
      this.listPatients(),
      this.listVisits(),
      this.listCustomFormulas(),
      this.getClient().query<TombstoneRecord>(`SELECT id, entityId, entityType, deletedAt FROM tombstones`),
    ]);

    if (
      initializedFlag ||
      patients.length > 0 ||
      visits.length > 0 ||
      customFormulas.length > 0
    ) {
      return {
        patients,
        visits,
        customFormulas,
        tombstones: tombRows.map((t) => ({
          id: t.id,
          entityId: t.entityId || t.id,
          entityType: t.entityType,
          deletedAt: Number(t.deletedAt || 0),
        })),
        engine: this.engineId,
        engineLabel: this.engineLabel,
      };
    }

    // 初次全新安装：注入示例档案
    const now = Date.now();
    const seedPatients = INITIAL_PATIENTS.map((p, idx) => ({
      ...p,
      createdAt: p.createdAt ?? now - (INITIAL_PATIENTS.length - idx) * 10,
      updatedAt: p.updatedAt ?? now - (INITIAL_PATIENTS.length - idx) * 10,
    }));
    const seedVisits = INITIAL_VISITS.map((v, idx) =>
      normalizeVisitRecord({
        ...v,
        createdAt: v.createdAt ?? now - (INITIAL_VISITS.length - idx) * 10,
        updatedAt: v.updatedAt ?? now - (INITIAL_VISITS.length - idx) * 10,
      })
    );

    await this.saveAll(seedPatients, seedVisits, [], []);
    return {
      patients: seedPatients,
      visits: seedVisits,
      customFormulas: [],
      tombstones: [],
      engine: this.engineId,
      engineLabel: this.engineLabel,
    };
  }

  async saveAll(
    patients: Patient[],
    visits: VisitRecord[],
    tombstones: TombstoneRecord[],
    customFormulas: FormulaTemplate[] = []
  ): Promise<void> {
    const now = Date.now();
    const cutoff = now - 90 * 24 * 60 * 60 * 1000;
    const prunedTombstones = tombstones.filter((t) => t.deletedAt >= cutoff);

    const statements: Array<{ sql: string; bind?: SqlValue[] }> = [
      { sql: `DELETE FROM visit_images` },
      { sql: `DELETE FROM formula_images` },
      { sql: `DELETE FROM visits` },
      { sql: `DELETE FROM patients` },
      { sql: `DELETE FROM custom_formulas` },
      { sql: `DELETE FROM tombstones` },
    ];

    for (const p of patients) {
      statements.push({
        sql: `INSERT OR REPLACE INTO patients
          (id, name, gender, age, phone, pinyin, firstVisitDate, tags, allergies, address, createdAt, updatedAt)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        bind: [
          p.id,
          p.name,
          p.gender || '女',
          p.age ?? 40,
          p.phone || '',
          p.pinyin || '',
          p.firstVisitDate || '',
          JSON.stringify(p.tags || []),
          p.allergies || '',
          p.address || '',
          p.createdAt ?? now,
          p.updatedAt ?? now,
        ],
      });
    }

    for (const v of visits) {
      const stmts = await this.buildSaveVisitStatements(v);
      // Skip individual DELETE FROM visit_images since table was wiped at transaction start
      for (const s of stmts) {
        if (!s.sql.startsWith('DELETE FROM visit_images')) {
          statements.push(s);
        }
      }
    }

    for (let idx = 0; idx < customFormulas.length; idx++) {
      const stmts = await this.buildSaveFormulaStatements(customFormulas[idx], idx);
      for (const s of stmts) {
        if (!s.sql.startsWith('DELETE FROM formula_images')) {
          statements.push(s);
        }
      }
    }

    for (const t of prunedTombstones) {
      statements.push({
        sql: `INSERT OR REPLACE INTO tombstones (id, entityId, entityType, deletedAt) VALUES (?, ?, ?, ?)`,
        bind: [t.id, t.entityId || t.id, t.entityType, t.deletedAt],
      });
    }

    statements.push({
      sql: `INSERT OR REPLACE INTO meta (key, valueJson) VALUES ('initialized_v1', 'true')`,
    });

    await this.enqueueWrite(async () => {
      await this.getClient().runBatch(statements);
      await this.pruneOrphanAssets();
      await this.syncExternalDbIfNeeded();
    });
  }

  async loadCloudSyncConfig(): Promise<CloudSyncConfig> {
    const defaults = getDefaultSyncConfig();
    const saved = await this.getMeta<Partial<CloudSyncConfig>>('sync_config');
    if (saved) {
      return {
        ...defaults,
        ...saved,
        webdav: { ...defaults.webdav, ...(saved.webdav || {}) },
        s3: { ...defaults.s3, ...(saved.s3 || {}) },
      };
    }
    try {
      const raw = localStorage.getItem('muyuan_sync_config_v1');
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<CloudSyncConfig>;
        return {
          ...defaults,
          ...parsed,
          webdav: { ...defaults.webdav, ...(parsed.webdav || {}) },
          s3: { ...defaults.s3, ...(parsed.s3 || {}) },
        };
      }
    } catch {
      // ignore
    }
    return defaults;
  }

  async saveCloudSyncConfig(config: CloudSyncConfig): Promise<void> {
    await this.putMeta('sync_config', config);
    try {
      localStorage.setItem('muyuan_sync_config_v1', JSON.stringify(config));
    } catch {
      // ignore
    }
  }

  async loadSyncLogs(): Promise<SyncLogEntry[]> {
    const logs = await this.getMeta<SyncLogEntry[]>('sync_logs');
    return Array.isArray(logs) ? logs : [];
  }

  async appendSyncLog(entry: SyncLogEntry): Promise<SyncLogEntry[]> {
    const existing = await this.loadSyncLogs();
    const next = [entry, ...existing].slice(0, MAX_SYNC_LOGS);
    await this.putMeta('sync_logs', next);
    return next;
  }

  async clearSyncLogs(): Promise<void> {
    await this.putMeta('sync_logs', []);
  }

  async createLocalSnapshot(
    reason: string,
    patients: Patient[],
    visits: VisitRecord[],
    tombstones: TombstoneRecord[],
    customFormulas: FormulaTemplate[] = []
  ): Promise<LocalSnapshot | null> {
    const normalizedVisits = visits.map(normalizeVisitRecord);
    const cleanVisits = normalizedVisits.map(toCleanExportVisit);
    const normalizedFormulas = customFormulas.map((f, idx) => normalizeFormulaTemplate(f, idx));
    const payloadJson = JSON.stringify({
      version: 4,
      createdAt: Date.now(),
      patients,
      visits: cleanVisits,
      customFormulas: normalizedFormulas,
      tombstones,
    });

    const snapshot: LocalSnapshot = {
      id: `snap-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: Date.now(),
      reason,
      patientCount: patients.length,
      visitCount: normalizedVisits.length,
      formulaCount: normalizedFormulas.length,
      imageCount:
        normalizedVisits.reduce((sum, v) => sum + (v.images?.length || 0), 0) +
        countFormulaImages(normalizedFormulas),
      sizeBytes: new Blob([payloadJson]).size,
      payloadJson,
    };

    try {
      const existing = await this.listLocalSnapshots();
      const updated = [snapshot, ...existing].slice(0, MAX_SNAPSHOTS);
      const statements: Array<{ sql: string; bind?: SqlValue[] }> = [
        { sql: `DELETE FROM snapshots` },
        ...updated.map((s) => ({
          sql: `INSERT INTO snapshots (id, reason, patientCount, visitCount, imageCount, formulaCount, sizeBytes, payloadJson, createdAt)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          bind: [
            s.id,
            s.reason,
            s.patientCount,
            s.visitCount,
            s.imageCount,
            s.formulaCount || 0,
            s.sizeBytes,
            s.payloadJson,
            s.createdAt,
          ],
        })),
      ];
      await this.enqueueWrite(async () => {
        await this.getClient().runBatch(statements);
        await this.syncExternalDbIfNeeded();
      });
      return snapshot;
    } catch {
      return null;
    }
  }

  async listLocalSnapshots(): Promise<LocalSnapshot[]> {
    const rows = await this.getClient().query<LocalSnapshot>(
      `SELECT id, reason, patientCount, visitCount, imageCount, formulaCount, sizeBytes, payloadJson, createdAt FROM snapshots ORDER BY createdAt DESC`
    );
    return rows.map((r) => ({
      id: r.id,
      reason: r.reason || '',
      patientCount: Number(r.patientCount || 0),
      visitCount: Number(r.visitCount || 0),
      imageCount: Number(r.imageCount || 0),
      formulaCount: Number(r.formulaCount || 0),
      sizeBytes: Number(r.sizeBytes || 0),
      payloadJson: r.payloadJson || '{}',
      createdAt: Number(r.createdAt || 0),
    }));
  }

  async deleteLocalSnapshot(snapshotId: string): Promise<LocalSnapshot[]> {
    await this.enqueueWrite(async () => {
      await this.getClient().exec(`DELETE FROM snapshots WHERE id = ?`, [snapshotId]);
      await this.syncExternalDbIfNeeded();
    });
    return this.listLocalSnapshots();
  }

  async getStorageStats(
    patients: Patient[],
    visits: VisitRecord[],
    tombstones: TombstoneRecord[],
    customFormulas: FormulaTemplate[] = []
  ): Promise<StorageStats> {
    const [snaps, assetFiles, legacyInfo] = await Promise.all([
      this.listLocalSnapshots(),
      this.assetDriver.listAssets(),
      hasLegacyIndexedDbData(),
    ]);

    const cleanTextPayload = JSON.stringify({
      patients,
      visits: visits.map((v) => ({ ...toCleanExportVisit(v), images: undefined, sectionImages: undefined })),
      customFormulas: customFormulas.map((f) => ({ ...f, images: undefined })),
      tombstones,
    });
    const payloadBytes = new Blob([cleanTextPayload]).size;
    const assetsBytes = assetFiles.reduce((sum, f) => sum + f.size, 0);
    const totalRefsCount =
      visits.reduce((sum, v) => sum + (v.images?.length || 0), 0) +
      countFormulaImages(customFormulas);

    let quotaUsedBytes: number | undefined;
    let quotaTotalBytes: number | undefined;
    if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
      try {
        const est = await navigator.storage.estimate();
        quotaUsedBytes = est.usage;
        quotaTotalBytes = est.quota;
      } catch {
        // ignore
      }
    }

    return {
      engine: this.engineId,
      engineLabel: this.engineLabel,
      patientCount: patients.length,
      visitCount: visits.length,
      formulaCount: customFormulas.length,
      imageCount: totalRefsCount,
      assetFileCount: assetFiles.length,
      dedupSavedCount: Math.max(0, totalRefsCount - assetFiles.length),
      tombstoneCount: tombstones.length,
      snapshotCount: snaps.length,
      payloadBytes: payloadBytes + assetsBytes,
      assetsBytes,
      quotaUsedBytes,
      quotaTotalBytes,
      legacyIndexedDbExists: legacyInfo.exists,
    };
  }

  async exportWholeBundle(options?: { includeCustomFormulas?: boolean }): Promise<Blob> {
    const includeFormulas = options?.includeCustomFormulas !== false;
    const zip = new JSZip();

    // 1. 导出真实 SQLite 二进制数据库文件 app.db
    const dbBytes = await this.getClient().exportDb();
    zip.file('app.db', dbBytes);

    // 2. 写入资产清单 manifest.json 便于跨端兼容查看
    const data = await this.loadAll();
    const formulas = includeFormulas ? data.customFormulas : [];
    const assetsFolder = zip.folder('assets');
    const assetFiles = await this.assetDriver.listAssets();

    // 收集需要打包的哈希集合
    const vImgs = await this.getClient().query<{ sha256_hash: string; mime_type: string }>(
      `SELECT DISTINCT sha256_hash, mime_type FROM visit_images`
    );
    const fImgs = includeFormulas
      ? await this.getClient().query<{ sha256_hash: string; mime_type: string }>(
          `SELECT DISTINCT sha256_hash, mime_type FROM formula_images`
        )
      : [];

    const neededHashes = new Set<string>([
      ...vImgs.map((x) => x.sha256_hash),
      ...fImgs.map((x) => x.sha256_hash),
    ]);

    const packedAssets: Record<string, string> = {};
    for (const f of assetFiles) {
      if (neededHashes.size > 0 && !neededHashes.has(f.hash)) continue;
      if (assetsFolder) {
        assetsFolder.file(f.name, await f.blob.arrayBuffer());
        packedAssets[f.hash] = f.name;
      }
    }

    // Fallback: if asset listing returned empty on some WebView, resolve referenced hashes individually
    for (const ref of [...vImgs, ...fImgs]) {
      if (packedAssets[ref.sha256_hash]) continue;
      const blob = await this.assetDriver.readAsset(ref.sha256_hash, ref.mime_type);
      if (blob && assetsFolder) {
        const fname = `${ref.sha256_hash}.${extensionFromMime(ref.mime_type)}`;
        assetsFolder.file(fname, await blob.arrayBuffer());
        packedAssets[ref.sha256_hash] = fname;
      }
    }

    zip.file(
      'manifest.json',
      JSON.stringify(
        {
          schema: 'muyuan-sqlite-bundle-v1',
          dbFile: 'app.db',
          exportedAt: Date.now(),
          engine: this.engineId,
          includeCustomFormulas: includeFormulas,
          patientCount: data.patients.length,
          visitCount: data.visits.length,
          formulaCount: formulas.length,
          assets: packedAssets,
        },
        null,
        2
      )
    );

    return zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
  }

  async importWholeBundle(
    zipBlob: Blob,
    options?: { includeCustomFormulas?: boolean }
  ): Promise<WholeBundleImportResult> {
    const includeFormulas = options?.includeCustomFormulas !== false;
    const zip = await JSZip.loadAsync(zipBlob);

    const assetDataUrls = new Map<string, string>();
    let verifiedAssetCount = 0;
    let corruptedAssetCount = 0;

    for (const [entryPath, fileObj] of Object.entries(zip.files)) {
      if (fileObj.dir || !entryPath.startsWith('assets/')) continue;
      const filename = entryPath.slice('assets/'.length);
      if (!filename) continue;
      const expectedHash = filename.replace(/\.[^.]+$/, '');
      const bytes = await fileObj.async('uint8array');
      const mime = sniffMimeFromBytes(bytes, filename);
      const blob = new Blob(
        [bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer],
        { type: mime }
      );
      const actualHash = await computeSha256Blob(blob);
      if (expectedHash && /^[a-f0-9]{16,}$/i.test(expectedHash) && actualHash !== expectedHash) {
        corruptedAssetCount++;
        continue;
      }
      verifiedAssetCount++;
      assetDataUrls.set(actualHash, await blobToDataUrl(blob));
    }

    // 优先读取真实 SQLite 二进制库 app.db（兼容旧版 muyuan.db 及 manifest.json）
    const dbEntry = zip.file('app.db') || zip.file('muyuan.db');
    if (dbEntry) {
      const dbBytes = await dbEntry.async('uint8array');
      const tempWorker = new SqliteWorkerClient();
      try {
        const initInfo = await tempWorker.init({ useMemoryOnly: true, initialDbBytes: dbBytes });
        const [pRows, vRows, vImgRows, fRows, fImgRows, tRows] = await Promise.all([
          tempWorker.query<Record<string, SqlValue>>(`SELECT * FROM patients ORDER BY updatedAt DESC`),
          tempWorker.query<Record<string, SqlValue>>(`SELECT * FROM visits ORDER BY updatedAt DESC`),
          tempWorker.query<Record<string, SqlValue>>(`SELECT * FROM visit_images ORDER BY sortOrder ASC`),
          tempWorker.query<Record<string, SqlValue>>(`SELECT * FROM custom_formulas ORDER BY updatedAt DESC`),
          tempWorker.query<Record<string, SqlValue>>(`SELECT * FROM formula_images ORDER BY sortOrder ASC`),
          tempWorker.query<Record<string, SqlValue>>(`SELECT * FROM tombstones`),
        ]);

        const patients: Patient[] = pRows.map((r) => ({
          id: String(r.id),
          name: String(r.name || ''),
          gender: (r.gender === '男' ? '男' : '女') as '男' | '女',
          age: Number(r.age ?? 40),
          phone: String(r.phone || ''),
          pinyin: String(r.pinyin || ''),
          firstVisitDate: String(r.firstVisitDate || ''),
          tags: (() => {
            try {
              const arr = JSON.parse(String(r.tags || '[]'));
              return Array.isArray(arr) ? arr : [];
            } catch {
              return [];
            }
          })(),
          allergies: r.allergies ? String(r.allergies) : undefined,
          address: r.address ? String(r.address) : undefined,
          createdAt: Number(r.createdAt || 0),
          updatedAt: Number(r.updatedAt || 0),
        }));

        const vImgMap = new Map<string, Array<{ section: string; hash: string }>>();
        for (const r of vImgRows) {
          const vid = String(r.visitId);
          const list = vImgMap.get(vid) || [];
          list.push({ section: String(r.section || 'legacy'), hash: String(r.sha256_hash) });
          vImgMap.set(vid, list);
        }

        const visits: VisitRecord[] = vRows.map((r) => {
          const vid = String(r.id);
          let base: Partial<VisitRecord> = {};
          try {
            base = JSON.parse(String(r.payloadJson || '{}')) as Partial<VisitRecord>;
          } catch {
            base = {};
          }
          const refs = vImgMap.get(vid) || [];
          const exam: string[] = [];
          const diagnosis: string[] = [];
          const prescription: string[] = [];
          const legacy: string[] = [];
          for (const ref of refs) {
            const url = assetDataUrls.get(ref.hash);
            if (!url) continue;
            if (ref.section === 'exam') exam.push(url);
            else if (ref.section === 'diagnosis') diagnosis.push(url);
            else if (ref.section === 'prescription') prescription.push(url);
            else legacy.push(url);
          }
          const allImgs = [...exam, ...diagnosis, ...prescription, ...legacy];
          return normalizeVisitRecord({
            ...base,
            id: vid,
            advice: base.advice ?? (r.advice ? String(r.advice) : ''),
            createdAt: Number(base.createdAt ?? r.createdAt ?? 0),
            updatedAt: Number(base.updatedAt ?? r.updatedAt ?? 0),
            images: allImgs,
            sectionImages:
              exam.length + diagnosis.length + prescription.length > 0
                ? { exam, diagnosis, prescription }
                : undefined,
          } as VisitRecord);
        });

        const fImgMap = new Map<string, string[]>();
        for (const r of fImgRows) {
          const fid = String(r.formulaId);
          const list = fImgMap.get(fid) || [];
          const url = assetDataUrls.get(String(r.sha256_hash));
          if (url) list.push(url);
          fImgMap.set(fid, list);
        }

        const customFormulas: FormulaTemplate[] = includeFormulas
          ? fRows.map((r, idx) =>
              normalizeFormulaTemplate(
                {
                  id: String(r.id),
                  name: String(r.name || ''),
                  category: String(r.category || '自拟方'),
                  source: String(r.source || '自拟/导入'),
                  composition: (() => {
                    try {
                      const arr = JSON.parse(String(r.compositionJson || '[]'));
                      return Array.isArray(arr) ? arr : [];
                    } catch {
                      return [];
                    }
                  })(),
                  rawDosage: r.rawDosage ? String(r.rawDosage) : undefined,
                  modernDosage: r.modernDosage ? String(r.modernDosage) : undefined,
                  indication: String(r.indication || ''),
                  usage: r.usage ? String(r.usage) : undefined,
                  contraindication: r.contraindication ? String(r.contraindication) : undefined,
                  originalText: r.originalText ? String(r.originalText) : undefined,
                  isCustom: Boolean(r.isCustom),
                  images: fImgMap.get(String(r.id)) || [],
                  createdAt: Number(r.createdAt || 0),
                  updatedAt: Number(r.updatedAt || 0),
                },
                idx
              )
            )
          : [];

        const tombstones: TombstoneRecord[] = tRows.map((r) => ({
          id: String(r.id),
          entityId: String(r.entityId || r.id),
          entityType: String(r.entityType) as TombstoneRecord['entityType'],
          deletedAt: Number(r.deletedAt || 0),
        }));

        const expectedHashSet = new Set<string>();
        for (const r of vImgRows) {
          if (r.sha256_hash) expectedHashSet.add(String(r.sha256_hash));
        }
        if (includeFormulas) {
          for (const r of fImgRows) {
            if (r.sha256_hash) expectedHashSet.add(String(r.sha256_hash));
          }
        }
        let missingAssetCount = 0;
        for (const h of expectedHashSet) {
          if (!assetDataUrls.has(h)) missingAssetCount++;
        }

        return {
          patients,
          visits,
          customFormulas,
          tombstones,
          verifiedAssetCount,
          corruptedAssetCount,
          missingAssetCount,
          migratedFromVersion: initInfo.migratedFromVersion,
        };
      } finally {
        tempWorker.terminate();
      }
    }

    // 兼容无 .db 的 JSON manifest ZIP 包
    const manifestEntry = zip.file('manifest.json');
    if (!manifestEntry) {
      throw new Error('ZIP 备份包中缺少 app.db / muyuan.db 或 manifest.json');
    }
    const { IndexedDbStorageAdapter } = await import('./adapter-indexeddb');
    const tempIdb = new IndexedDbStorageAdapter();
    return tempIdb.importWholeBundle(zipBlob, options);
  }

  async getMigrationStatus(): Promise<MigrationStatus> {
    const legacyInfo = await hasLegacyIndexedDbData();
    return {
      ...this.migrationStatus,
      hasLegacyIndexedDb: legacyInfo.exists,
      legacyPatientCount: legacyInfo.patientCount,
      legacyVisitCount: legacyInfo.visitCount,
      legacyFormulaCount: legacyInfo.formulaCount,
    };
  }

  async clearLegacyIndexedDb(): Promise<boolean> {
    const ok = await clearLegacyIndexedDbData();
    if (ok) {
      this.migrationStatus = {
        ...this.migrationStatus,
        hasLegacyIndexedDb: false,
        legacyPatientCount: 0,
        legacyVisitCount: 0,
        legacyFormulaCount: 0,
        lastMessage: '已安全清除旧版 IndexedDB 冗余备份',
      };
    }
    return ok;
  }
}
