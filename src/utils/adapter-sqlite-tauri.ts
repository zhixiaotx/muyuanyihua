import { invoke } from '@tauri-apps/api/core';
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
import { base64ToBlob, blobToBase64, blobToDataUrl } from './hashUtil';
import {
  clearLegacyIndexedDbData,
  hasLegacyIndexedDbData,
  migrateIndexedDBToSqlite,
} from './migrate-indexed-to-sqlite';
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

type SqlPrimitive = string | number | boolean | null;

interface TauriStorageInitInfo {
  platform: 'android' | 'pc' | string;
  engineId: string;
  dbPath: string;
  assetsDir: string;
  schemaVersion: number;
}

interface TauriSavedAssetInfo {
  hash: string;
  mime: string;
  ext: string;
  filename: string;
  size: number;
}

interface TauriReadAssetResult {
  mime: string;
  size: number;
  base64: string;
}

interface TauriAssetEntryInfo {
  name: string;
  hash: string;
  mime: string;
  size: number;
}

interface TauriZipImportPayload {
  hasDb: boolean;
  manifestJson?: string | null;
  patients: Array<Record<string, unknown>>;
  visits: Array<Record<string, unknown>>;
  visitImages: Array<Record<string, unknown>>;
  customFormulas: Array<Record<string, unknown>>;
  formulaImages: Array<Record<string, unknown>>;
  tombstones: Array<Record<string, unknown>>;
  verifiedAssetCount: number;
  corruptedAssetCount: number;
  missingAssetCount?: number;
  migratedFromVersion?: number | null;
  assets: Record<string, string>;
}

const MAX_SNAPSHOTS = 15;
const MAX_SYNC_LOGS = 40;

export class TauriSqliteAdapter implements IStorageAdapter {
  private _engineId: StorageEngineId = 'tauri-sqlite-desktop';
  private _engineLabel = 'Tauri 原生 SQLite + 本地文件夹 assets (PC)';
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

  get engineId(): StorageEngineId {
    return this._engineId;
  }

  get engineLabel(): string {
    return this._engineLabel;
  }

  private enqueueWrite<T>(task: () => Promise<T>): Promise<T> {
    const next = this.writeQueue.then(task, task);
    this.writeQueue = next.catch(() => {});
    return next;
  }

  private query<T = Record<string, unknown>>(sql: string, bind?: SqlPrimitive[]): Promise<T[]> {
    return invoke<T[]>('storage_query', { sql, bind: bind ?? null });
  }

  private exec(sql: string, bind?: SqlPrimitive[]): Promise<void> {
    return invoke<void>('storage_exec', { sql, bind: bind ?? null });
  }

  private runBatch(statements: Array<{ sql: string; bind?: SqlPrimitive[] }>): Promise<void> {
    return invoke<void>('storage_run_batch', {
      statements: statements.map((s) => ({
        sql: s.sql,
        bind: s.bind ?? null,
      })),
    });
  }

  async init(options?: InitAdapterOptions): Promise<void> {
    if (this.initialized) return;

    const info = await invoke<TauriStorageInitInfo>('storage_init');
    if (info.platform === 'android' || info.engineId === 'tauri-sqlite-android') {
      this._engineId = 'tauri-sqlite-android';
      this._engineLabel = 'Tauri Mobile 原生 SQLite + 安卓 App 私有目录 assets';
    } else {
      this._engineId = 'tauri-sqlite-desktop';
      this._engineLabel = 'Tauri 原生 SQLite + 本地文件夹 assets (PC)';
    }

    const counts = await this.query<{ c: number }>(
      `SELECT (SELECT COUNT(*) FROM patients) + (SELECT COUNT(*) FROM visits) + (SELECT COUNT(*) FROM custom_formulas) AS c`
    );
    const currentRows = Number(counts[0]?.c || 0);
    const legacyInfo = await hasLegacyIndexedDbData();

    if (currentRows === 0 && legacyInfo.exists) {
      const res = await migrateIndexedDBToSqlite(
        {
          runBatch: async (statements) => {
            await this.runBatch(
              statements.map((s) => ({
                sql: s.sql,
                bind: (s.bind || []).map((v) =>
                  v instanceof Uint8Array ? '' : (v as SqlPrimitive)
                ),
              }))
            );
          },
          writeAssetBlob: async (_hash, mime, blob) => {
            const b64 = await blobToBase64(blob);
            const saved = await invoke<TauriSavedAssetInfo>('storage_save_asset', {
              bytesB64: b64,
              mimeType: mime || blob.type || 'image/jpeg',
            });
            this.dataUrlCache.set(saved.hash, await blobToDataUrl(blob));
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
          ? `已自动无损迁移 ${res.okCount} 条记录及 ${res.imageCount} 份媒体文件至原生 SQLite`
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

    const res = await invoke<TauriReadAssetResult | null>('storage_read_asset', {
      hash,
      mimeType: mime ?? null,
    });
    if (!res) return null;

    const dataUrl = `data:${res.mime};base64,${res.base64}`;
    this.dataUrlCache.set(hash, dataUrl);
    return dataUrl;
  }

  private async storeDataUrlAsset(
    dataUrl: string
  ): Promise<{ hash: string; mime: string; size: number } | null> {
    if (!dataUrl || !dataUrl.startsWith('data:')) return null;
    const headerMatch = dataUrl.match(/^data:([^;,]+)(?:;base64)?,(.*)$/i);
    if (!headerMatch) return null;

    const mime = headerMatch[1] || 'image/jpeg';
    const b64 = headerMatch[2] || '';
    const saved = await invoke<TauriSavedAssetInfo>('storage_save_asset', {
      bytesB64: b64,
      mimeType: mime,
    });
    if (!this.dataUrlCache.has(saved.hash)) {
      this.dataUrlCache.set(saved.hash, dataUrl);
    }
    return { hash: saved.hash, mime: saved.mime, size: saved.size };
  }

  private async getMeta<T>(key: string): Promise<T | null> {
    const rows = await this.query<{ valueJson: string }>(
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
    await this.enqueueWrite(() =>
      this.exec(`INSERT OR REPLACE INTO meta (key, valueJson) VALUES (?, ?)`, [
        key,
        JSON.stringify(value),
      ])
    );
  }

  async listPatients(): Promise<Patient[]> {
    const rows = await this.query<Record<string, unknown>>(
      `SELECT * FROM patients ORDER BY updatedAt DESC`
    );
    return rows.map((r) => ({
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
  }

  async getPatient(id: string): Promise<Patient | null> {
    const rows = await this.query<Record<string, unknown>>(
      `SELECT * FROM patients WHERE id = ?`,
      [id]
    );
    if (!rows.length) return null;
    const r = rows[0];
    return {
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
    };
  }

  async savePatient(p: Patient): Promise<void> {
    const now = Date.now();
    await this.enqueueWrite(() =>
      this.exec(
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
      )
    );
  }

  async deletePatient(id: string): Promise<void> {
    await this.enqueueWrite(async () => {
      await this.runBatch([
        { sql: `DELETE FROM visits WHERE patientId = ?`, bind: [id] },
        { sql: `DELETE FROM patients WHERE id = ?`, bind: [id] },
      ]);
      await this.pruneOrphanAssets();
    });
  }

  async listVisits(patientId?: string): Promise<VisitRecord[]> {
    const rows = await this.query<{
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

    const imgRows = await this.query<{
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
  ): Promise<Array<{ sql: string; bind?: SqlPrimitive[] }>> {
    const normalized = normalizeVisitRecord(visit);
    const clean = toCleanExportVisit(normalized);
    const now = Date.now();
    const statements: Array<{ sql: string; bind?: SqlPrimitive[] }> = [];

    const imgEntries: Array<{ section: string; hash: string; mime: string; size: number; order: number }> = [];
    const sec = normalized.sectionImages;
    if (sec && (sec.exam?.length || 0) + (sec.diagnosis?.length || 0) + (sec.prescription?.length || 0) > 0) {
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
    await this.enqueueWrite(() => this.runBatch(stmts));
  }

  async deleteVisit(id: string): Promise<void> {
    await this.enqueueWrite(async () => {
      await this.exec(`DELETE FROM visits WHERE id = ?`, [id]);
      await this.pruneOrphanAssets();
    });
  }

  async listCustomFormulas(): Promise<FormulaTemplate[]> {
    const rows = await this.query<Record<string, unknown>>(
      `SELECT * FROM custom_formulas ORDER BY updatedAt DESC`
    );
    const imgRows = await this.query<{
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
      const refs = imgsByFormula.get(String(r.id)) || [];
      const imgs: string[] = [];
      for (const ref of refs) {
        const u = await this.resolveImageDataUrl(ref.hash, ref.mime);
        if (u) imgs.push(u);
      }

      hydrated.push(
        normalizeFormulaTemplate(
          {
            id: String(r.id),
            name: String(r.name || ''),
            category: String(r.category || '自拟方'),
            source: String(r.source || '自拟/导入'),
            composition: (() => {
              try {
                const parsed = JSON.parse(String(r.compositionJson || '[]'));
                return Array.isArray(parsed) ? parsed : [];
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
  ): Promise<Array<{ sql: string; bind?: SqlPrimitive[] }>> {
    const normalized = normalizeFormulaTemplate(f, idx);
    const now = Date.now();
    const statements: Array<{ sql: string; bind?: SqlPrimitive[] }> = [];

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
    await this.enqueueWrite(() => this.runBatch(stmts));
  }

  async deleteFormula(id: string): Promise<void> {
    await this.enqueueWrite(async () => {
      await this.exec(`DELETE FROM custom_formulas WHERE id = ?`, [id]);
      await this.pruneOrphanAssets();
    });
  }

  async saveImageBlob(blob: Blob): Promise<{ hash: string; mime: string }> {
    const b64 = await blobToBase64(blob);
    const saved = await invoke<TauriSavedAssetInfo>('storage_save_asset', {
      bytesB64: b64,
      mimeType: blob.type || 'image/jpeg',
    });
    this.dataUrlCache.set(saved.hash, `data:${saved.mime};base64,${b64}`);
    return { hash: saved.hash, mime: saved.mime };
  }

  async getImageBlob(hash: string, mime?: string): Promise<Blob | null> {
    const res = await invoke<TauriReadAssetResult | null>('storage_read_asset', {
      hash,
      mimeType: mime ?? null,
    });
    if (!res) return null;
    return base64ToBlob(res.base64, res.mime);
  }

  async getImageDataUrl(hash: string, mime?: string): Promise<string | null> {
    return this.resolveImageDataUrl(hash, mime);
  }

  async deleteImage(hash: string): Promise<void> {
    this.dataUrlCache.delete(hash);
    await invoke<void>('storage_delete_asset', { hash });
  }

  private async pruneOrphanAssets(): Promise<void> {
    try {
      const referenced = new Set<string>();
      const [vImgs, fImgs] = await Promise.all([
        this.query<{ sha256_hash: string }>(`SELECT DISTINCT sha256_hash FROM visit_images`),
        this.query<{ sha256_hash: string }>(`SELECT DISTINCT sha256_hash FROM formula_images`),
      ]);
      for (const r of vImgs) referenced.add(r.sha256_hash);
      for (const r of fImgs) referenced.add(r.sha256_hash);

      const files = await invoke<TauriAssetEntryInfo[]>('storage_list_assets');
      for (const file of files) {
        if (!referenced.has(file.hash)) {
          this.dataUrlCache.delete(file.hash);
          await invoke<void>('storage_delete_asset', { hash: file.hash });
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
      this.query<TombstoneRecord>(`SELECT id, entityId, entityType, deletedAt FROM tombstones`),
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

    const statements: Array<{ sql: string; bind?: SqlPrimitive[] }> = [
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
      await this.runBatch(statements);
      await this.pruneOrphanAssets();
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
      const statements: Array<{ sql: string; bind?: SqlPrimitive[] }> = [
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
      await this.enqueueWrite(() => this.runBatch(statements));
      return snapshot;
    } catch {
      return null;
    }
  }

  async listLocalSnapshots(): Promise<LocalSnapshot[]> {
    const rows = await this.query<LocalSnapshot>(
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
    await this.enqueueWrite(() =>
      this.exec(`DELETE FROM snapshots WHERE id = ?`, [snapshotId])
    );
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
      invoke<TauriAssetEntryInfo[]>('storage_list_assets').catch(() => [] as TauriAssetEntryInfo[]),
      hasLegacyIndexedDbData(),
    ]);

    const cleanTextPayload = JSON.stringify({
      patients,
      visits: visits.map((v) => ({ ...toCleanExportVisit(v), images: undefined, sectionImages: undefined })),
      customFormulas: customFormulas.map((f) => ({ ...f, images: undefined })),
      tombstones,
    });
    const payloadBytes = new Blob([cleanTextPayload]).size;
    const assetsBytes = assetFiles.reduce((sum, f) => sum + Number(f.size || 0), 0);
    const totalRefsCount =
      visits.reduce((sum, v) => sum + (v.images?.length || 0), 0) +
      countFormulaImages(customFormulas);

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
      legacyIndexedDbExists: legacyInfo.exists,
    };
  }

  async exportWholeBundle(options?: { includeCustomFormulas?: boolean }): Promise<Blob> {
    const includeFormulas = options?.includeCustomFormulas !== false;
    const [data, vImgs, fImgs] = await Promise.all([
      this.loadAll(),
      this.query<{ sha256_hash: string }>(`SELECT DISTINCT sha256_hash FROM visit_images`),
      includeFormulas
        ? this.query<{ sha256_hash: string }>(`SELECT DISTINCT sha256_hash FROM formula_images`)
        : Promise.resolve<Array<{ sha256_hash: string }>>([]),
    ]);

    const allowedHashes = Array.from(
      new Set([...vImgs.map((x) => x.sha256_hash), ...fImgs.map((x) => x.sha256_hash)])
    );

    const manifestJson = JSON.stringify(
      {
        schema: 'muyuan-sqlite-bundle-v1',
        dbFile: 'app.db',
        exportedAt: Date.now(),
        engine: this.engineId,
        includeCustomFormulas: includeFormulas,
        patientCount: data.patients.length,
        visitCount: data.visits.length,
        formulaCount: includeFormulas ? data.customFormulas.length : 0,
      },
      null,
      2
    );

    const buffer = await invoke<ArrayBuffer>('storage_export_zip', {
      manifestJson,
      allowedHashes,
    });
    return new Blob([buffer], { type: 'application/zip' });
  }

  async importWholeBundle(
    zipBlob: Blob,
    options?: { includeCustomFormulas?: boolean }
  ): Promise<WholeBundleImportResult> {
    const includeFormulas = options?.includeCustomFormulas !== false;
    const zipB64 = await blobToBase64(zipBlob);
    const res = await invoke<TauriZipImportPayload>('storage_import_zip', {
      zipB64,
      includeCustomFormulas: includeFormulas,
    });

    if (res.hasDb) {
      const patients: Patient[] = res.patients.map((r) => ({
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
      for (const r of res.visitImages) {
        const vid = String(r.visitId);
        const list = vImgMap.get(vid) || [];
        list.push({ section: String(r.section || 'legacy'), hash: String(r.sha256_hash) });
        vImgMap.set(vid, list);
      }

      const visits: VisitRecord[] = res.visits.map((r) => {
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
          const url = res.assets[ref.hash];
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
      for (const r of res.formulaImages) {
        const fid = String(r.formulaId);
        const list = fImgMap.get(fid) || [];
        const url = res.assets[String(r.sha256_hash)];
        if (url) list.push(url);
        fImgMap.set(fid, list);
      }

      const customFormulas: FormulaTemplate[] = includeFormulas
        ? res.customFormulas.map((r, idx) =>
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

      const tombstones: TombstoneRecord[] = res.tombstones.map((r) => ({
        id: String(r.id),
        entityId: String(r.entityId || r.id),
        entityType: String(r.entityType) as TombstoneRecord['entityType'],
        deletedAt: Number(r.deletedAt || 0),
      }));

      return {
        patients,
        visits,
        customFormulas,
        tombstones,
        verifiedAssetCount: res.verifiedAssetCount,
        corruptedAssetCount: res.corruptedAssetCount,
        missingAssetCount: res.missingAssetCount ?? 0,
        migratedFromVersion: res.migratedFromVersion ?? undefined,
      };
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
