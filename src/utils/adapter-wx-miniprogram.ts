import JSZip from 'jszip';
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
  ALL_MEDIA_EXTENSIONS,
  blobToBase64,
  blobToDataUrl,
  computeSha256Blob,
  dataUrlToBlob,
  extensionFromMime,
  sniffMimeFromBytes,
} from './hashUtil';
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

interface WxFileSystemManager {
  mkdirSync(dirPath: string, recursive?: boolean): void;
  accessSync(path: string): void;
  readdirSync(dirPath: string): string[];
  readFileSync(filePath: string, encoding?: 'base64' | 'utf8'): string | ArrayBuffer;
  writeFileSync(filePath: string, data: string | ArrayBuffer, encoding?: 'base64' | 'utf8'): void;
  unlinkSync(filePath: string): void;
  statSync?(path: string): { size?: number };
}

interface WxMiniProgramGlobal {
  env?: {
    USER_DATA_PATH?: string;
  };
  getFileSystemManager?: () => WxFileSystemManager;
  getStorageSync?: (key: string) => unknown;
  setStorageSync?: (key: string, data: unknown) => void;
}

interface WxStoredVisitRef extends Omit<VisitRecord, 'images' | 'sectionImages'> {
  assetRefs?: Array<{ section: 'exam' | 'diagnosis' | 'prescription' | 'legacy'; hash: string; mime: string }>;
}

interface WxStoredFormulaRef extends Omit<FormulaTemplate, 'images'> {
  assetRefs?: Array<{ hash: string; mime: string }>;
}

interface WxDbEnvelope {
  version: number;
  initialized: boolean;
  patients: Patient[];
  visits: WxStoredVisitRef[];
  customFormulas: WxStoredFormulaRef[];
  tombstones: TombstoneRecord[];
}

const WX_META_SYNC_CONFIG_KEY = 'muyuan_wx_sync_config_v1';
const WX_META_SYNC_LOGS_KEY = 'muyuan_wx_sync_logs_v1';
const WX_META_SNAPSHOTS_KEY = 'muyuan_wx_snapshots_v1';
const WX_DB_STORAGE_KEY = 'muyuan_wx_db_v1';
const MAX_SNAPSHOTS = 15;
const MAX_SYNC_LOGS = 40;

const getWxGlobal = (): WxMiniProgramGlobal | null => {
  const g = globalThis as unknown as { wx?: WxMiniProgramGlobal };
  return g?.wx ?? null;
};

export const isWxMiniProgramRuntime = (): boolean => {
  const wx = getWxGlobal();
  return Boolean(
    wx &&
      typeof wx.env?.USER_DATA_PATH === 'string' &&
      wx.env.USER_DATA_PATH.length > 0 &&
      typeof wx.getFileSystemManager === 'function'
  );
};

export class WxMiniProgramStorageAdapter implements IStorageAdapter {
  readonly engineId: StorageEngineId = 'wx-miniprogram';
  readonly engineLabel = '微信小程序本地沙盒 (${USER_DATA_PATH}/assets + 缩略图索引)';

  private fs: WxFileSystemManager | null = null;
  private userDataPath = '';
  private assetsDir = '';
  private dbFilePath = '';
  private dataUrlCache = new Map<string, string>();
  private initialized = false;

  private ensureRuntime(): { fs: WxFileSystemManager; wx: WxMiniProgramGlobal } {
    const wx = getWxGlobal();
    if (!wx || !wx.env?.USER_DATA_PATH || typeof wx.getFileSystemManager !== 'function') {
      throw new Error('当前非微信小程序运行环境，无法访问 wx.env.USER_DATA_PATH');
    }
    if (!this.fs) {
      this.fs = wx.getFileSystemManager();
      this.userDataPath = wx.env.USER_DATA_PATH.replace(/\/+$/, '');
      this.assetsDir = `${this.userDataPath}/assets`;
      this.dbFilePath = `${this.userDataPath}/muyuan_ehr_db.json`;
      try {
        this.fs.accessSync(this.assetsDir);
      } catch {
        this.fs.mkdirSync(this.assetsDir, true);
      }
    }
    return { fs: this.fs, wx };
  }

  async init(_options?: InitAdapterOptions): Promise<void> {
    if (this.initialized) return;
    this.ensureRuntime();
    this.initialized = true;
  }

  private readDbEnvelope(): WxDbEnvelope {
    const { fs, wx } = this.ensureRuntime();
    try {
      const rawFile = fs.readFileSync(this.dbFilePath, 'utf8');
      if (typeof rawFile === 'string' && rawFile.trim()) {
        const parsed = JSON.parse(rawFile) as Partial<WxDbEnvelope>;
        return {
          version: Number(parsed.version || 2),
          initialized: Boolean(parsed.initialized),
          patients: Array.isArray(parsed.patients) ? parsed.patients : [],
          visits: Array.isArray(parsed.visits) ? parsed.visits : [],
          customFormulas: Array.isArray(parsed.customFormulas) ? parsed.customFormulas : [],
          tombstones: Array.isArray(parsed.tombstones) ? parsed.tombstones : [],
        };
      }
    } catch {
      // fallback to wx.getStorageSync
    }

    try {
      const stored = wx.getStorageSync?.(WX_DB_STORAGE_KEY);
      if (stored && typeof stored === 'object') {
        const parsed = stored as Partial<WxDbEnvelope>;
        return {
          version: Number(parsed.version || 2),
          initialized: Boolean(parsed.initialized),
          patients: Array.isArray(parsed.patients) ? parsed.patients : [],
          visits: Array.isArray(parsed.visits) ? parsed.visits : [],
          customFormulas: Array.isArray(parsed.customFormulas) ? parsed.customFormulas : [],
          tombstones: Array.isArray(parsed.tombstones) ? parsed.tombstones : [],
        };
      }
    } catch {
      // ignore
    }

    return {
      version: 2,
      initialized: false,
      patients: [],
      visits: [],
      customFormulas: [],
      tombstones: [],
    };
  }

  private writeDbEnvelope(env: WxDbEnvelope): void {
    const { fs, wx } = this.ensureRuntime();
    const json = JSON.stringify(env);
    fs.writeFileSync(this.dbFilePath, json, 'utf8');
    try {
      wx.setStorageSync?.(WX_DB_STORAGE_KEY, {
        ...env,
        // Keep metadata index in storage sync only when small
        ...(json.length > 512_000 ? { visits: [], customFormulas: [] } : {}),
      });
    } catch {
      // ignore storage quota fallback
    }
  }

  private findAssetPath(hash: string, mime?: string): string | null {
    const { fs } = this.ensureRuntime();
    if (mime) {
      const preferred = `${this.assetsDir}/${hash}.${extensionFromMime(mime)}`;
      try {
        fs.accessSync(preferred);
        return preferred;
      } catch {
        // continue search
      }
    }
    for (const ext of ALL_MEDIA_EXTENSIONS) {
      const candidate = `${this.assetsDir}/${hash}.${ext}`;
      try {
        fs.accessSync(candidate);
        return candidate;
      } catch {
        // continue
      }
    }
    return null;
  }

  private async storeDataUrl(dataUrl: string): Promise<{ hash: string; mime: string } | null> {
    if (!dataUrl || !dataUrl.startsWith('data:')) return null;
    const blob = await dataUrlToBlob(dataUrl);
    const saved = await this.saveImageBlob(blob);
    if (!this.dataUrlCache.has(saved.hash)) {
      this.dataUrlCache.set(saved.hash, dataUrl);
    }
    return saved;
  }

  private async dehydrateVisit(v: VisitRecord): Promise<WxStoredVisitRef> {
    const normalized = normalizeVisitRecord(v);
    const clean = toCleanExportVisit(normalized);
    const assetRefs: WxStoredVisitRef['assetRefs'] = [];
    const sec = normalized.sectionImages;
    if (sec && (sec.exam?.length || 0) + (sec.diagnosis?.length || 0) + (sec.prescription?.length || 0) > 0) {
      for (const u of sec.exam || []) {
        const s = await this.storeDataUrl(u);
        if (s) assetRefs.push({ section: 'exam', ...s });
      }
      for (const u of sec.diagnosis || []) {
        const s = await this.storeDataUrl(u);
        if (s) assetRefs.push({ section: 'diagnosis', ...s });
      }
      for (const u of sec.prescription || []) {
        const s = await this.storeDataUrl(u);
        if (s) assetRefs.push({ section: 'prescription', ...s });
      }
    } else if (normalized.images && normalized.images.length > 0) {
      for (const u of normalized.images) {
        const s = await this.storeDataUrl(u);
        if (s) assetRefs.push({ section: 'legacy', ...s });
      }
    }
    const base = { ...clean } as Record<string, unknown>;
    delete base.images;
    delete base.sectionImages;
    return {
      ...(base as Omit<VisitRecord, 'images' | 'sectionImages'>),
      assetRefs,
    };
  }

  private async hydrateVisit(refVisit: WxStoredVisitRef): Promise<VisitRecord> {
    const exam: string[] = [];
    const diagnosis: string[] = [];
    const prescription: string[] = [];
    const legacy: string[] = [];

    for (const ref of refVisit.assetRefs || []) {
      const dataUrl = await this.getImageDataUrl(ref.hash, ref.mime);
      if (!dataUrl) continue;
      if (ref.section === 'exam') exam.push(dataUrl);
      else if (ref.section === 'diagnosis') diagnosis.push(dataUrl);
      else if (ref.section === 'prescription') prescription.push(dataUrl);
      else legacy.push(dataUrl);
    }
    const base = { ...refVisit } as Record<string, unknown>;
    delete base.assetRefs;
    const allImgs = [...exam, ...diagnosis, ...prescription, ...legacy];
    return normalizeVisitRecord({
      ...(base as unknown as VisitRecord),
      images: allImgs,
      sectionImages:
        exam.length + diagnosis.length + prescription.length > 0
          ? { exam, diagnosis, prescription }
          : undefined,
    });
  }

  private async dehydrateFormula(f: FormulaTemplate, idx = 0): Promise<WxStoredFormulaRef> {
    const normalized = normalizeFormulaTemplate(f, idx);
    const assetRefs: WxStoredFormulaRef['assetRefs'] = [];
    for (const img of normalized.images || []) {
      const s = await this.storeDataUrl(img);
      if (s) assetRefs.push(s);
    }
    const base = { ...normalized } as Record<string, unknown>;
    delete base.images;
    return {
      ...(base as Omit<FormulaTemplate, 'images'>),
      assetRefs,
    };
  }

  private async hydrateFormula(refFormula: WxStoredFormulaRef, idx = 0): Promise<FormulaTemplate> {
    const imgs: string[] = [];
    for (const ref of refFormula.assetRefs || []) {
      const u = await this.getImageDataUrl(ref.hash, ref.mime);
      if (u) imgs.push(u);
    }
    const base = { ...refFormula } as Record<string, unknown>;
    delete base.assetRefs;
    return normalizeFormulaTemplate(
      {
        ...(base as unknown as FormulaTemplate),
        images: imgs,
      },
      idx
    );
  }

  async loadAll(): Promise<DatabaseLoadResult> {
    const env = this.readDbEnvelope();
    if (env.initialized || env.patients.length > 0 || env.visits.length > 0 || env.customFormulas.length > 0) {
      const [visits, customFormulas] = await Promise.all([
        Promise.all(env.visits.map((v) => this.hydrateVisit(v))),
        Promise.all(env.customFormulas.map((f, idx) => this.hydrateFormula(f, idx))),
      ]);
      return {
        patients: [...env.patients].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)),
        visits: visits.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)),
        customFormulas: customFormulas.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)),
        tombstones: env.tombstones,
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
    const cutoff = Date.now() - 90 * 24 * 60 * 60 * 1000;
    const prunedTombstones = tombstones.filter((t) => t.deletedAt >= cutoff);
    const [storedVisits, storedFormulas] = await Promise.all([
      Promise.all(visits.map((v) => this.dehydrateVisit(v))),
      Promise.all(customFormulas.map((f, idx) => this.dehydrateFormula(f, idx))),
    ]);

    this.writeDbEnvelope({
      version: 2,
      initialized: true,
      patients,
      visits: storedVisits,
      customFormulas: storedFormulas,
      tombstones: prunedTombstones,
    });
  }

  async listPatients(): Promise<Patient[]> {
    return this.readDbEnvelope().patients;
  }

  async getPatient(id: string): Promise<Patient | null> {
    return this.readDbEnvelope().patients.find((p) => p.id === id) || null;
  }

  async savePatient(p: Patient): Promise<void> {
    const env = this.readDbEnvelope();
    const next = env.patients.some((x) => x.id === p.id)
      ? env.patients.map((x) => (x.id === p.id ? p : x))
      : [p, ...env.patients];
    this.writeDbEnvelope({ ...env, initialized: true, patients: next });
  }

  async deletePatient(id: string): Promise<void> {
    const env = this.readDbEnvelope();
    this.writeDbEnvelope({
      ...env,
      patients: env.patients.filter((p) => p.id !== id),
      visits: env.visits.filter((v) => v.patientId !== id),
    });
  }

  async listVisits(patientId?: string): Promise<VisitRecord[]> {
    const env = this.readDbEnvelope();
    const filtered = patientId ? env.visits.filter((v) => v.patientId === patientId) : env.visits;
    return Promise.all(filtered.map((v) => this.hydrateVisit(v)));
  }

  async saveVisit(v: VisitRecord): Promise<void> {
    const env = this.readDbEnvelope();
    const stored = await this.dehydrateVisit(v);
    const next = env.visits.some((x) => x.id === v.id)
      ? env.visits.map((x) => (x.id === v.id ? stored : x))
      : [stored, ...env.visits];
    this.writeDbEnvelope({ ...env, initialized: true, visits: next });
  }

  async deleteVisit(id: string): Promise<void> {
    const env = this.readDbEnvelope();
    this.writeDbEnvelope({
      ...env,
      visits: env.visits.filter((v) => v.id !== id),
    });
  }

  async listCustomFormulas(): Promise<FormulaTemplate[]> {
    const env = this.readDbEnvelope();
    return Promise.all(env.customFormulas.map((f, idx) => this.hydrateFormula(f, idx)));
  }

  async saveFormula(f: FormulaTemplate): Promise<void> {
    const env = this.readDbEnvelope();
    const stored = await this.dehydrateFormula(f, 0);
    const next = env.customFormulas.some((x) => x.id === f.id)
      ? env.customFormulas.map((x) => (x.id === f.id ? stored : x))
      : [stored, ...env.customFormulas];
    this.writeDbEnvelope({ ...env, initialized: true, customFormulas: next });
  }

  async deleteFormula(id: string): Promise<void> {
    const env = this.readDbEnvelope();
    this.writeDbEnvelope({
      ...env,
      customFormulas: env.customFormulas.filter((f) => f.id !== id),
    });
  }

  async saveImageBlob(blob: Blob): Promise<{ hash: string; mime: string }> {
    const { fs } = this.ensureRuntime();
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const hash = await computeSha256Blob(blob);
    const mime = sniffMimeFromBytes(bytes, `asset.${extensionFromMime(blob.type)}`) || blob.type || 'image/jpeg';
    const targetPath = `${this.assetsDir}/${hash}.${extensionFromMime(mime)}`;
    try {
      fs.accessSync(targetPath);
    } catch {
      const b64 = await blobToBase64(blob);
      fs.writeFileSync(targetPath, b64, 'base64');
    }
    return { hash, mime };
  }

  async getImageBlob(hash: string, mime?: string): Promise<Blob | null> {
    const { fs } = this.ensureRuntime();
    const path = this.findAssetPath(hash, mime);
    if (!path) return null;
    try {
      const b64 = fs.readFileSync(path, 'base64');
      if (typeof b64 === 'string') {
        const clean = b64.replace(/\s+/g, '');
        const binary = atob(clean);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
          bytes[i] = binary.charCodeAt(i);
        }
        const resolvedMime = mime || sniffMimeFromBytes(bytes, path);
        return new Blob([bytes], { type: resolvedMime });
      }
      if (b64 instanceof ArrayBuffer) {
        const bytes = new Uint8Array(b64);
        const resolvedMime = mime || sniffMimeFromBytes(bytes, path);
        return new Blob([bytes], { type: resolvedMime });
      }
    } catch {
      return null;
    }
    return null;
  }

  async getImageDataUrl(hash: string, mime?: string): Promise<string | null> {
    const cached = this.dataUrlCache.get(hash);
    if (cached) return cached;
    const blob = await this.getImageBlob(hash, mime);
    if (!blob) return null;
    const dataUrl = await blobToDataUrl(blob);
    this.dataUrlCache.set(hash, dataUrl);
    return dataUrl;
  }

  async deleteImage(hash: string): Promise<void> {
    const { fs } = this.ensureRuntime();
    this.dataUrlCache.delete(hash);
    for (const ext of ALL_MEDIA_EXTENSIONS) {
      try {
        fs.unlinkSync(`${this.assetsDir}/${hash}.${ext}`);
      } catch {
        // ignore missing
      }
    }
  }

  async loadCloudSyncConfig(): Promise<CloudSyncConfig> {
    const defaults = getDefaultSyncConfig();
    const { wx } = this.ensureRuntime();
    try {
      const saved = wx.getStorageSync?.(WX_META_SYNC_CONFIG_KEY) as Partial<CloudSyncConfig> | undefined;
      if (saved && typeof saved === 'object') {
        return {
          ...defaults,
          ...saved,
          webdav: { ...defaults.webdav, ...(saved.webdav || {}) },
          s3: { ...defaults.s3, ...(saved.s3 || {}) },
        };
      }
    } catch {
      // ignore
    }
    return defaults;
  }

  async saveCloudSyncConfig(config: CloudSyncConfig): Promise<void> {
    const { wx } = this.ensureRuntime();
    wx.setStorageSync?.(WX_META_SYNC_CONFIG_KEY, config);
  }

  async loadSyncLogs(): Promise<SyncLogEntry[]> {
    const { wx } = this.ensureRuntime();
    try {
      const logs = wx.getStorageSync?.(WX_META_SYNC_LOGS_KEY);
      return Array.isArray(logs) ? (logs as SyncLogEntry[]) : [];
    } catch {
      return [];
    }
  }

  async appendSyncLog(entry: SyncLogEntry): Promise<SyncLogEntry[]> {
    const { wx } = this.ensureRuntime();
    const next = [entry, ...(await this.loadSyncLogs())].slice(0, MAX_SYNC_LOGS);
    wx.setStorageSync?.(WX_META_SYNC_LOGS_KEY, next);
    return next;
  }

  async clearSyncLogs(): Promise<void> {
    const { wx } = this.ensureRuntime();
    wx.setStorageSync?.(WX_META_SYNC_LOGS_KEY, []);
  }

  async createLocalSnapshot(
    reason: string,
    patients: Patient[],
    visits: VisitRecord[],
    tombstones: TombstoneRecord[],
    customFormulas: FormulaTemplate[] = []
  ): Promise<LocalSnapshot | null> {
    const { wx } = this.ensureRuntime();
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
      const next = [snapshot, ...existing].slice(0, MAX_SNAPSHOTS);
      wx.setStorageSync?.(WX_META_SNAPSHOTS_KEY, next);
      return snapshot;
    } catch {
      return null;
    }
  }

  async listLocalSnapshots(): Promise<LocalSnapshot[]> {
    const { wx } = this.ensureRuntime();
    try {
      const snaps = wx.getStorageSync?.(WX_META_SNAPSHOTS_KEY);
      return Array.isArray(snaps) ? (snaps as LocalSnapshot[]) : [];
    } catch {
      return [];
    }
  }

  async deleteLocalSnapshot(snapshotId: string): Promise<LocalSnapshot[]> {
    const { wx } = this.ensureRuntime();
    const next = (await this.listLocalSnapshots()).filter((s) => s.id !== snapshotId);
    wx.setStorageSync?.(WX_META_SNAPSHOTS_KEY, next);
    return next;
  }

  async getStorageStats(
    patients: Patient[],
    visits: VisitRecord[],
    tombstones: TombstoneRecord[],
    customFormulas: FormulaTemplate[] = []
  ): Promise<StorageStats> {
    const { fs } = this.ensureRuntime();
    const snaps = await this.listLocalSnapshots();
    let assetNames: string[] = [];
    try {
      assetNames = fs.readdirSync(this.assetsDir);
    } catch {
      assetNames = [];
    }
    let assetsBytes = 0;
    for (const name of assetNames) {
      try {
        assetsBytes += Number(fs.statSync?.(`${this.assetsDir}/${name}`)?.size || 0);
      } catch {
        // ignore
      }
    }
    const cleanTextPayload = JSON.stringify({
      patients,
      visits: visits.map((v) => ({ ...toCleanExportVisit(v), images: undefined, sectionImages: undefined })),
      customFormulas: customFormulas.map((f) => ({ ...f, images: undefined })),
      tombstones,
    });
    const payloadBytes = new Blob([cleanTextPayload]).size;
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
      assetFileCount: assetNames.length,
      dedupSavedCount: Math.max(0, totalRefsCount - assetNames.length),
      tombstoneCount: tombstones.length,
      snapshotCount: snaps.length,
      payloadBytes: payloadBytes + assetsBytes,
      assetsBytes,
      legacyIndexedDbExists: false,
    };
  }

  async exportWholeBundle(options?: { includeCustomFormulas?: boolean }): Promise<Blob> {
    const includeFormulas = options?.includeCustomFormulas !== false;
    const data = await this.loadAll();
    const zip = new JSZip();
    const assetsFolder = zip.folder('assets');
    const assetRefsMap: Record<string, string> = {};

    const dehydrateItemImages = async (urls: string[]) => {
      const refs: Array<{ hash: string; mime: string }> = [];
      for (const url of urls) {
        if (!url.startsWith('data:')) continue;
        const blob = await dataUrlToBlob(url);
        const hash = await computeSha256Blob(blob);
        const bytes = new Uint8Array(await blob.arrayBuffer());
        const mime = sniffMimeFromBytes(bytes, `asset.${extensionFromMime(blob.type)}`) || blob.type || 'image/jpeg';
        const fname = `${hash}.${extensionFromMime(mime)}`;
        if (assetsFolder && !assetRefsMap[hash]) {
          assetsFolder.file(fname, bytes);
          assetRefsMap[hash] = fname;
        }
        refs.push({ hash, mime });
      }
      return refs;
    };

    const manifestVisits = await Promise.all(
      data.visits.map(async (v) => {
        const clean = toCleanExportVisit(normalizeVisitRecord(v));
        const sec = v.sectionImages;
        const examRefs = sec?.exam ? await dehydrateItemImages(sec.exam) : [];
        const diagRefs = sec?.diagnosis ? await dehydrateItemImages(sec.diagnosis) : [];
        const rxRefs = sec?.prescription ? await dehydrateItemImages(sec.prescription) : [];
        const legacyRefs =
          examRefs.length + diagRefs.length + rxRefs.length === 0 && v.images
            ? await dehydrateItemImages(v.images)
            : [];
        const base = { ...clean } as Record<string, unknown>;
        delete base.images;
        delete base.sectionImages;
        return {
          ...base,
          assetRefs: { exam: examRefs, diagnosis: diagRefs, prescription: rxRefs, legacy: legacyRefs },
        };
      })
    );

    const manifestFormulas = includeFormulas
      ? await Promise.all(
          data.customFormulas.map(async (f) => {
            const fRefs = f.images ? await dehydrateItemImages(f.images) : [];
            const base = { ...f } as Record<string, unknown>;
            delete base.images;
            return { ...base, assetRefs: fRefs };
          })
        )
      : [];

    zip.file(
      'manifest.json',
      JSON.stringify(
        {
          schema: 'muyuan-wx-bundle-v1',
          exportedAt: Date.now(),
          engine: this.engineId,
          includeCustomFormulas: includeFormulas,
          patients: data.patients,
          visits: manifestVisits,
          customFormulas: manifestFormulas,
          tombstones: data.tombstones,
          assets: assetRefsMap,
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
    const { IndexedDbStorageAdapter } = await import('./adapter-indexeddb');
    const fallback = new IndexedDbStorageAdapter();
    return fallback.importWholeBundle(zipBlob, options);
  }

  async getMigrationStatus(): Promise<MigrationStatus> {
    return {
      performed: false,
      hasLegacyIndexedDb: false,
      legacyPatientCount: 0,
      legacyVisitCount: 0,
      legacyFormulaCount: 0,
    };
  }

  async clearLegacyIndexedDb(): Promise<boolean> {
    return true;
  }
}
