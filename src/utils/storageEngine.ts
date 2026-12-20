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
  InitAdapterOptions,
  MigrationStatus,
  StorageEngineId,
  StorageStats,
  WholeBundleImportResult,
  storageApi,
} from './storageApi';

export type {
  DatabaseLoadResult,
  InitAdapterOptions,
  MigrationStatus,
  StorageEngineId,
  StorageStats,
  WholeBundleImportResult,
};

export { getDefaultSyncConfig, storageApi };

export const loadInitialDatabase = async (
  options?: InitAdapterOptions
): Promise<DatabaseLoadResult> => storageApi.loadAll(options);

export const saveDatabaseState = async (
  patients: Patient[],
  visits: VisitRecord[],
  tombstones: TombstoneRecord[],
  customFormulas: FormulaTemplate[] = []
): Promise<void> => storageApi.saveAll(patients, visits, tombstones, customFormulas);

export const loadCloudSyncConfig = async (): Promise<CloudSyncConfig> =>
  storageApi.loadCloudSyncConfig();

export const saveCloudSyncConfig = async (config: CloudSyncConfig): Promise<void> =>
  storageApi.saveCloudSyncConfig(config);

export const loadSyncLogs = async (): Promise<SyncLogEntry[]> => storageApi.loadSyncLogs();

export const appendSyncLog = async (entry: SyncLogEntry): Promise<SyncLogEntry[]> =>
  storageApi.appendSyncLog(entry);

export const clearSyncLogs = async (): Promise<void> => storageApi.clearSyncLogs();

export const createLocalSnapshot = async (
  reason: string,
  patients: Patient[],
  visits: VisitRecord[],
  tombstones: TombstoneRecord[],
  customFormulas: FormulaTemplate[] = []
): Promise<LocalSnapshot | null> =>
  storageApi.createLocalSnapshot(reason, patients, visits, tombstones, customFormulas);

export const listLocalSnapshots = async (): Promise<LocalSnapshot[]> =>
  storageApi.listLocalSnapshots();

export const deleteLocalSnapshot = async (snapshotId: string): Promise<LocalSnapshot[]> =>
  storageApi.deleteLocalSnapshot(snapshotId);

export const getStorageStats = async (
  patients: Patient[],
  visits: VisitRecord[],
  tombstones: TombstoneRecord[],
  customFormulas: FormulaTemplate[] = []
): Promise<StorageStats> =>
  storageApi.getStorageStats(patients, visits, tombstones, customFormulas);

export const exportSqliteZipBundle = async (options?: {
  includeCustomFormulas?: boolean;
}): Promise<Blob> => storageApi.exportZipBundle(options);

export const importSqliteZipBundle = async (
  zipBlob: Blob,
  options?: { includeCustomFormulas?: boolean }
): Promise<WholeBundleImportResult> => storageApi.importZipBundle(zipBlob, options);

export const getStorageMigrationStatus = async (): Promise<MigrationStatus> =>
  storageApi.getMigrationStatus();

export const clearLegacyIndexedDbStorage = async (): Promise<boolean> =>
  storageApi.clearLegacyIndexedDb();
