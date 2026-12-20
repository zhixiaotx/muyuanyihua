import type { SqlValue } from '@sqlite.org/sqlite-wasm';
import {
  CloudSyncConfig,
  FormulaTemplate,
  Patient,
  SyncLogEntry,
  TombstoneRecord,
  VisitRecord,
} from '../types';
import { computeSha256Blob, dataUrlToBlob } from './hashUtil';
import { normalizeVisitRecord, toCleanExportVisit } from './exportImport';
import { normalizeFormulaTemplate } from './formulaImport';

const LEGACY_IDB_NAME = 'muyuan_ehr_db_v2';
const LEGACY_IDB_VERSION = 2;

export interface LegacyIndexedDbSummary {
  exists: boolean;
  patientCount: number;
  visitCount: number;
  formulaCount: number;
  tombstoneCount: number;
}

export interface MigrationTarget {
  runBatch(statements: Array<{ sql: string; bind?: SqlValue[] }>): Promise<void>;
  writeAssetBlob(hash: string, mime: string, blob: Blob): Promise<void>;
}

const openExistingLegacyIdb = (): Promise<IDBDatabase | null> =>
  new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') {
      resolve(null);
      return;
    }
    try {
      let upgradedBlank = false;
      const req = indexedDB.open(LEGACY_IDB_NAME, LEGACY_IDB_VERSION);
      req.onupgradeneeded = () => {
        upgradedBlank = true;
        const db = req.result;
        if (!db.objectStoreNames.contains('patients')) db.createObjectStore('patients', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('visits')) db.createObjectStore('visits', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('custom_formulas')) db.createObjectStore('custom_formulas', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('tombstones')) db.createObjectStore('tombstones', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('snapshots')) db.createObjectStore('snapshots', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'key' });
      };
      req.onsuccess = () => {
        const db = req.result;
        if (upgradedBlank) {
          db.close();
          try {
            indexedDB.deleteDatabase(LEGACY_IDB_NAME);
          } catch {
            // ignore
          }
          resolve(null);
          return;
        }
        resolve(db);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });

const readAllFromStore = <T>(db: IDBDatabase, storeName: string): Promise<T[]> =>
  new Promise((resolve) => {
    if (!db.objectStoreNames.contains(storeName)) {
      resolve([]);
      return;
    }
    try {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).getAll();
      req.onsuccess = () => resolve((req.result as T[]) || []);
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });

const readMetaValue = <T>(db: IDBDatabase, key: string): Promise<T | null> =>
  new Promise((resolve) => {
    if (!db.objectStoreNames.contains('meta')) {
      resolve(null);
      return;
    }
    try {
      const tx = db.transaction('meta', 'readonly');
      const req = tx.objectStore('meta').get(key);
      req.onsuccess = () => resolve((req.result?.value as T) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });

export const hasLegacyIndexedDbData = async (): Promise<LegacyIndexedDbSummary> => {
  const db = await openExistingLegacyIdb();
  if (!db) {
    return {
      exists: false,
      patientCount: 0,
      visitCount: 0,
      formulaCount: 0,
      tombstoneCount: 0,
    };
  }
  try {
    const [patients, visits, formulas, tombstones] = await Promise.all([
      readAllFromStore<Patient>(db, 'patients'),
      readAllFromStore<VisitRecord>(db, 'visits'),
      readAllFromStore<FormulaTemplate>(db, 'custom_formulas'),
      readAllFromStore<TombstoneRecord>(db, 'tombstones'),
    ]);
    const hasAny = patients.length > 0 || visits.length > 0 || formulas.length > 0;
    return {
      exists: hasAny,
      patientCount: patients.length,
      visitCount: visits.length,
      formulaCount: formulas.length,
      tombstoneCount: tombstones.length,
    };
  } finally {
    db.close();
  }
};

export const clearLegacyIndexedDbData = async (): Promise<boolean> => {
  if (typeof indexedDB === 'undefined') return false;
  return new Promise((resolve) => {
    try {
      const req = indexedDB.deleteDatabase(LEGACY_IDB_NAME);
      req.onsuccess = () => resolve(true);
      req.onerror = () => resolve(false);
      req.onblocked = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
};

export const migrateIndexedDBToSqlite = async (
  target: MigrationTarget,
  onProgress?: (pct: number, msg: string) => void
): Promise<{
  success: boolean;
  total: number;
  okCount: number;
  imageCount: number;
  errMsg?: string;
}> => {
  const report = (pct: number, msg: string) => onProgress?.(pct, msg);
  report(5, '正在检查旧版 IndexedDB 本地医案库...');

  const db = await openExistingLegacyIdb();
  if (!db) {
    return { success: false, total: 0, okCount: 0, imageCount: 0, errMsg: '未检测到旧版 IndexedDB 数据' };
  }

  try {
    const [patients, rawVisits, rawFormulas, tombstones, syncConfig, syncLogs] =
      await Promise.all([
        readAllFromStore<Patient>(db, 'patients'),
        readAllFromStore<VisitRecord>(db, 'visits'),
        readAllFromStore<FormulaTemplate>(db, 'custom_formulas'),
        readAllFromStore<TombstoneRecord>(db, 'tombstones'),
        readMetaValue<CloudSyncConfig>(db, 'sync_config'),
        readMetaValue<SyncLogEntry[]>(db, 'sync_logs'),
      ]);

    const visits = rawVisits.map(normalizeVisitRecord);
    const customFormulas = rawFormulas.map((f, idx) => normalizeFormulaTemplate(f, idx));
    const totalCount = patients.length + visits.length + customFormulas.length;

    if (totalCount === 0) {
      return { success: false, total: 0, okCount: 0, imageCount: 0 };
    }

    const statements: Array<{ sql: string; bind?: SqlValue[] }> = [];
    let processed = 0;
    let imageCount = 0;
    const now = Date.now();

    report(12, `正在迁移 ${patients.length} 位患者档案...`);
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
      processed++;
    }

    report(25, '正在提取并去重就诊医案图片（请勿关闭页面）...');
    for (let vIdx = 0; vIdx < visits.length; vIdx++) {
      const v = visits[vIdx];
      const cleanVisit = toCleanExportVisit(v);
      const imageRows: Array<{
        id: string;
        section: string;
        hash: string;
        mime: string;
        order: number;
      }> = [];

      const pushImageFromDataUrl = async (
        dataUrl: string,
        section: string,
        order: number
      ) => {
        if (!dataUrl || !dataUrl.startsWith('data:')) return;
        const blob = await dataUrlToBlob(dataUrl);
        const hash = await computeSha256Blob(blob);
        const mime = blob.type || 'image/jpeg';
        await target.writeAssetBlob(hash, mime, blob);
        imageRows.push({
          id: `${v.id}_${section}_${order}`,
          section,
          hash,
          mime,
          order,
        });
        imageCount++;
      };

      const sec = v.sectionImages;
      if (sec && ((sec.exam?.length || 0) + (sec.diagnosis?.length || 0) + (sec.prescription?.length || 0) > 0)) {
        let order = 0;
        for (const u of sec.exam || []) {
          await pushImageFromDataUrl(u, 'exam', order++);
        }
        for (const u of sec.diagnosis || []) {
          await pushImageFromDataUrl(u, 'diagnosis', order++);
        }
        for (const u of sec.prescription || []) {
          await pushImageFromDataUrl(u, 'prescription', order++);
        }
      } else if (v.images && v.images.length > 0) {
        let order = 0;
        for (const u of v.images) {
          await pushImageFromDataUrl(u, 'legacy', order++);
        }
      }

      // Strip Base64 strings from SQLite row; images live strictly in OPFS/Filesystem assets/
      const metaVisitPayload = {
        ...cleanVisit,
        images: undefined,
        sectionImages: undefined,
      };

      statements.push({
        sql: `INSERT OR REPLACE INTO visits
          (id, patientId, patientName, date, visitType, payloadJson, advice, createdAt, updatedAt)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        bind: [
          v.id,
          v.patientId,
          v.patientName || '',
          v.date || '',
          v.visitType || '复诊',
          JSON.stringify(metaVisitPayload),
          v.advice || '',
          v.createdAt ?? now,
          v.updatedAt ?? now,
        ],
      });

      for (const img of imageRows) {
        statements.push({
          sql: `INSERT OR REPLACE INTO visit_images
            (id, visitId, section, sha256_hash, mime_type, sortOrder, createdAt)
            VALUES (?, ?, ?, ?, ?, ?, ?)`,
          bind: [img.id, v.id, img.section, img.hash, img.mime, img.order, now],
        });
      }

      processed++;
      // Yield occasionally on big image batches to keep progress UI responsive
      if (vIdx % 3 === 0) {
        const pct = 25 + Math.floor((processed / Math.max(1, totalCount)) * 45);
        report(pct, `已处理 ${processed}/${totalCount} 条记录（已去重图片 ${imageCount} 张）...`);
        await new Promise<void>((r) => setTimeout(r, 0));
      }
    }

    report(75, '正在迁移自拟方与方剂图片...');
    for (const f of customFormulas) {
      const fImgs = f.images || [];
      statements.push({
        sql: `INSERT OR REPLACE INTO custom_formulas
          (id, name, category, source, compositionJson, rawDosage, modernDosage, indication, usage, contraindication, originalText, isCustom, createdAt, updatedAt)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        bind: [
          f.id,
          f.name,
          f.category || '自拟方',
          f.source || '自拟/导入',
          JSON.stringify(f.composition || []),
          f.rawDosage || '',
          f.modernDosage || '',
          f.indication || '',
          f.usage || '',
          f.contraindication || '',
          f.originalText || '',
          f.isCustom !== false ? 1 : 0,
          f.createdAt ?? now,
          f.updatedAt ?? now,
        ],
      });

      for (let i = 0; i < fImgs.length; i++) {
        const u = fImgs[i];
        if (!u || !u.startsWith('data:')) continue;
        const blob = await dataUrlToBlob(u);
        const hash = await computeSha256Blob(blob);
        const mime = blob.type || 'image/jpeg';
        await target.writeAssetBlob(hash, mime, blob);
        imageCount++;
        statements.push({
          sql: `INSERT OR REPLACE INTO formula_images
            (id, formulaId, sha256_hash, mime_type, sortOrder)
            VALUES (?, ?, ?, ?, ?)`,
          bind: [`${f.id}_img_${i}`, f.id, hash, mime, i],
        });
      }
      processed++;
    }

    report(88, '正在迁移删除墓碑与同步配置...');
    for (const t of tombstones) {
      statements.push({
        sql: `INSERT OR REPLACE INTO tombstones (id, entityId, entityType, deletedAt) VALUES (?, ?, ?, ?)`,
        bind: [t.id, t.entityId || t.id, t.entityType, t.deletedAt],
      });
    }

    if (syncConfig) {
      statements.push({
        sql: `INSERT OR REPLACE INTO meta (key, valueJson) VALUES ('sync_config', ?)`,
        bind: [JSON.stringify(syncConfig)],
      });
    }
    if (syncLogs && syncLogs.length > 0) {
      statements.push({
        sql: `INSERT OR REPLACE INTO meta (key, valueJson) VALUES ('sync_logs', ?)`,
        bind: [JSON.stringify(syncLogs)],
      });
    }

    statements.push({
      sql: `INSERT OR REPLACE INTO meta (key, valueJson) VALUES ('migration_info', ?)`,
      bind: [
        JSON.stringify({
          migratedAt: now,
          patientCount: patients.length,
          visitCount: visits.length,
          formulaCount: customFormulas.length,
          imageCount,
        }),
      ],
    });

    report(94, '正在提交 SQLite 原子事务...');
    await target.runBatch(statements);
    report(100, '迁移完成！旧 IndexedDB 数据已保留兜底，可随时在存储中心确认清除');
    return { success: true, total: totalCount, okCount: processed, imageCount };
  } catch (err) {
    return {
      success: false,
      total: 0,
      okCount: 0,
      imageCount: 0,
      errMsg: err instanceof Error ? err.message : String(err),
    };
  } finally {
    db.close();
  }
};
