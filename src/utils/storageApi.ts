import {
  CloudSyncConfig,
  FormulaTemplate,
  LocalSnapshot,
  Patient,
  SyncLogEntry,
  TombstoneRecord,
  VisitRecord,
} from '../types';
import {
  DatabaseLoadResult,
  getDefaultSyncConfig,
  getStorageAdapterSync,
  InitAdapterOptions,
  initStorageAdapter,
  IStorageAdapter,
  MigrationStatus,
  StorageEngineId,
  StorageStats,
  WholeBundleImportResult,
} from './storageAdapter';

export type {
  DatabaseLoadResult,
  InitAdapterOptions,
  IStorageAdapter,
  MigrationStatus,
  StorageEngineId,
  StorageStats,
  WholeBundleImportResult,
};

export { getDefaultSyncConfig };

export interface StorageEngineInfo {
  engineId: StorageEngineId;
  engineLabel: string;
}

/**
 * 统一跨平台存储接口 `storageApi`
 * - PC 桌面端（Tauri Desktop）：Rust `#[tauri::command]` 原生 SQLite (`app.db`) + 本地文件夹 `assets/`（SHA-256 命名图片与视频）
 * - Web 端（浏览器 / H5）：`@sqlite.org/sqlite-wasm` + OPFS（微信/老旧浏览器平滑降级 IndexedDB）
 * - Android 端（Tauri Mobile）：App 私有目录 `assets/` + 原生 SQLite (`app.db`)（并兼容 Capacitor 兜底）
 * - 统一导出/导入：`.zip` 混合包（`app.db` + `assets/*` + `manifest.json`）
 */
export const storageApi = {
  getDefaultSyncConfig,

  async init(options?: InitAdapterOptions): Promise<IStorageAdapter> {
    return initStorageAdapter(options);
  },

  getAdapterSync(): IStorageAdapter | null {
    return getStorageAdapterSync();
  },

  async getEngineInfo(): Promise<StorageEngineInfo> {
    const adapter = await initStorageAdapter();
    return {
      engineId: adapter.engineId,
      engineLabel: adapter.engineLabel,
    };
  },

  // 全量读取与批量持久化
  async loadAll(options?: InitAdapterOptions): Promise<DatabaseLoadResult> {
    const adapter = await initStorageAdapter(options);
    return adapter.loadAll();
  },

  async saveAll(
    patients: Patient[],
    visits: VisitRecord[],
    tombstones: TombstoneRecord[],
    customFormulas: FormulaTemplate[] = []
  ): Promise<void> {
    const adapter = await initStorageAdapter();
    return adapter.saveAll(patients, visits, tombstones, customFormulas);
  },

  // 患者 CRUD
  async listPatients(): Promise<Patient[]> {
    const adapter = await initStorageAdapter();
    return adapter.listPatients();
  },

  async getPatient(id: string): Promise<Patient | null> {
    const adapter = await initStorageAdapter();
    return adapter.getPatient(id);
  },

  async savePatient(patient: Patient): Promise<void> {
    const adapter = await initStorageAdapter();
    return adapter.savePatient(patient);
  },

  async deletePatient(id: string): Promise<void> {
    const adapter = await initStorageAdapter();
    return adapter.deletePatient(id);
  },

  // 医案 CRUD
  async listVisits(patientId?: string): Promise<VisitRecord[]> {
    const adapter = await initStorageAdapter();
    return adapter.listVisits(patientId);
  },

  async saveVisit(visit: VisitRecord): Promise<void> {
    const adapter = await initStorageAdapter();
    return adapter.saveVisit(visit);
  },

  async deleteVisit(id: string): Promise<void> {
    const adapter = await initStorageAdapter();
    return adapter.deleteVisit(id);
  },

  // 自拟方剂 CRUD
  async listCustomFormulas(): Promise<FormulaTemplate[]> {
    const adapter = await initStorageAdapter();
    return adapter.listCustomFormulas();
  },

  async saveFormula(formula: FormulaTemplate): Promise<void> {
    const adapter = await initStorageAdapter();
    return adapter.saveFormula(formula);
  },

  async deleteFormula(id: string): Promise<void> {
    const adapter = await initStorageAdapter();
    return adapter.deleteFormula(id);
  },

  // 媒体资产（图片 & 视频，按 SHA-256 哈希去重落盘 assets/）
  async saveAsset(blob: Blob): Promise<{ hash: string; mime: string }> {
    const adapter = await initStorageAdapter();
    return adapter.saveImageBlob(blob);
  },

  async getAssetBlob(hash: string, mime?: string): Promise<Blob | null> {
    const adapter = await initStorageAdapter();
    return adapter.getImageBlob(hash, mime);
  },

  async getAssetDataUrl(hash: string, mime?: string): Promise<string | null> {
    const adapter = await initStorageAdapter();
    return adapter.getImageDataUrl(hash, mime);
  },

  async deleteAsset(hash: string): Promise<void> {
    const adapter = await initStorageAdapter();
    return adapter.deleteImage(hash);
  },

  // 云端同步配置与审计日志
  async loadCloudSyncConfig(): Promise<CloudSyncConfig> {
    const adapter = await initStorageAdapter();
    return adapter.loadCloudSyncConfig();
  },

  async saveCloudSyncConfig(config: CloudSyncConfig): Promise<void> {
    const adapter = await initStorageAdapter();
    return adapter.saveCloudSyncConfig(config);
  },

  async loadSyncLogs(): Promise<SyncLogEntry[]> {
    const adapter = await initStorageAdapter();
    return adapter.loadSyncLogs();
  },

  async appendSyncLog(entry: SyncLogEntry): Promise<SyncLogEntry[]> {
    const adapter = await initStorageAdapter();
    return adapter.appendSyncLog(entry);
  },

  async clearSyncLogs(): Promise<void> {
    const adapter = await initStorageAdapter();
    return adapter.clearSyncLogs();
  },

  // 本机时光机快照
  async createLocalSnapshot(
    reason: string,
    patients: Patient[],
    visits: VisitRecord[],
    tombstones: TombstoneRecord[],
    customFormulas: FormulaTemplate[] = []
  ): Promise<LocalSnapshot | null> {
    const adapter = await initStorageAdapter();
    return adapter.createLocalSnapshot(reason, patients, visits, tombstones, customFormulas);
  },

  async listLocalSnapshots(): Promise<LocalSnapshot[]> {
    const adapter = await initStorageAdapter();
    return adapter.listLocalSnapshots();
  },

  async deleteLocalSnapshot(snapshotId: string): Promise<LocalSnapshot[]> {
    const adapter = await initStorageAdapter();
    return adapter.deleteLocalSnapshot(snapshotId);
  },

  // 引擎状态与存储体积诊断
  async getStorageStats(
    patients: Patient[],
    visits: VisitRecord[],
    tombstones: TombstoneRecord[],
    customFormulas: FormulaTemplate[] = []
  ): Promise<StorageStats> {
    const adapter = await initStorageAdapter();
    return adapter.getStorageStats(patients, visits, tombstones, customFormulas);
  },

  // 统一 ZIP 打包导出（app.db + assets/* + manifest.json）与导入恢复
  async exportZipBundle(options?: { includeCustomFormulas?: boolean }): Promise<Blob> {
    const adapter = await initStorageAdapter();
    return adapter.exportWholeBundle(options);
  },

  async importZipBundle(
    zipBlob: Blob,
    options?: { includeCustomFormulas?: boolean }
  ): Promise<WholeBundleImportResult> {
    const adapter = await initStorageAdapter();
    return adapter.importWholeBundle(zipBlob, options);
  },

  // IndexedDB → SQLite 迁移诊断与旧库手动清理
  async getMigrationStatus(): Promise<MigrationStatus> {
    const adapter = await initStorageAdapter();
    return adapter.getMigrationStatus();
  },

  async clearLegacyIndexedDb(): Promise<boolean> {
    const adapter = await initStorageAdapter();
    return adapter.clearLegacyIndexedDb();
  },
};

export default storageApi;
