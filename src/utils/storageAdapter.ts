import { Capacitor } from '@capacitor/core';
import { isTauri } from '@tauri-apps/api/core';
import {
  CloudSyncConfig,
  FormulaTemplate,
  LocalSnapshot,
  Patient,
  SyncLogEntry,
  TombstoneRecord,
  VisitRecord,
} from '../types';
import { isOpfsSupported, isWeChatBrowser } from './opfsUtil';

export type StorageEngineId =
  | 'tauri-sqlite-desktop'
  | 'tauri-sqlite-android'
  | 'sqlite-opfs'
  | 'sqlite-capacitor'
  | 'wx-miniprogram'
  | 'indexeddb'
  | 'localstorage';

export interface DatabaseLoadResult {
  patients: Patient[];
  visits: VisitRecord[];
  customFormulas: FormulaTemplate[];
  tombstones: TombstoneRecord[];
  engine: StorageEngineId;
  engineLabel?: string;
}

export interface StorageStats {
  engine: StorageEngineId;
  engineLabel?: string;
  patientCount: number;
  visitCount: number;
  formulaCount: number;
  imageCount: number;
  assetFileCount?: number;
  dedupSavedCount?: number;
  tombstoneCount: number;
  snapshotCount: number;
  payloadBytes: number;
  assetsBytes?: number;
  quotaUsedBytes?: number;
  quotaTotalBytes?: number;
  legacyIndexedDbExists?: boolean;
}

export interface StoredImageRef {
  id: string;
  hash: string;
  mime: string;
  size?: number;
}

export interface MigrationStatus {
  performed: boolean;
  hasLegacyIndexedDb: boolean;
  legacyPatientCount: number;
  legacyVisitCount: number;
  legacyFormulaCount: number;
  migratedAt?: number;
  lastMessage?: string;
}

export interface InitAdapterOptions {
  onMigrationProgress?: (pct: number, msg: string) => void;
}

export interface WholeBundleImportResult {
  patients: Patient[];
  visits: VisitRecord[];
  customFormulas: FormulaTemplate[];
  tombstones: TombstoneRecord[];
  verifiedAssetCount: number;
  corruptedAssetCount: number;
  missingAssetCount?: number;
  migratedFromVersion?: number;
}

export const getDefaultSyncConfig = (): CloudSyncConfig => {
  const randomId =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `dev-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  return {
    enabled: false,
    provider: 'webdav',
    autoSyncOnLaunch: false,
    autoSyncOnSave: false,
    syncExportCustomFormulas: true,
    syncImportCustomFormulas: true,
    e2eeEnabled: false,
    e2eePassphrase: '',
    webdav: {
      url: 'https://dav.jianguoyun.com/dav/',
      username: '',
      password: '',
      remotePath: '/muyuan-ehr',
      corsProxyUrl: '',
    },
    s3: {
      endpoint: '',
      region: 'auto',
      bucket: '',
      prefix: 'muyuan-ehr',
      accessKeyId: '',
      secretAccessKey: '',
      forcePathStyle: true,
      corsProxyUrl: '',
    },
    deviceId: randomId,
  };
};

export interface IStorageAdapter {
  readonly engineId: StorageEngineId;
  readonly engineLabel: string;

  init(options?: InitAdapterOptions): Promise<void>;

  // 全量初始化加载与批量持久化（与 App.tsx 实时同步配合）
  loadAll(): Promise<DatabaseLoadResult>;
  saveAll(
    patients: Patient[],
    visits: VisitRecord[],
    tombstones: TombstoneRecord[],
    customFormulas: FormulaTemplate[]
  ): Promise<void>;

  // 实体级 CRUD 接口（参考存储抽象层）
  listPatients(): Promise<Patient[]>;
  getPatient(id: string): Promise<Patient | null>;
  savePatient(p: Patient): Promise<void>;
  deletePatient(id: string): Promise<void>;

  listVisits(patientId?: string): Promise<VisitRecord[]>;
  saveVisit(v: VisitRecord): Promise<void>;
  deleteVisit(id: string): Promise<void>;

  listCustomFormulas(): Promise<FormulaTemplate[]>;
  saveFormula(f: FormulaTemplate): Promise<void>;
  deleteFormula(id: string): Promise<void>;

  // 独立图片二进制资产存储（SHA-256 哈希去重，不将 Base64 塞入 SQL 表）
  saveImageBlob(blob: Blob): Promise<{ hash: string; mime: string }>;
  getImageBlob(hash: string, mime?: string): Promise<Blob | null>;
  getImageDataUrl(hash: string, mime?: string): Promise<string | null>;
  deleteImage(hash: string): Promise<void>;

  // 配置、日志与本机快照
  loadCloudSyncConfig(): Promise<CloudSyncConfig>;
  saveCloudSyncConfig(config: CloudSyncConfig): Promise<void>;
  loadSyncLogs(): Promise<SyncLogEntry[]>;
  appendSyncLog(entry: SyncLogEntry): Promise<SyncLogEntry[]>;
  clearSyncLogs(): Promise<void>;

  createLocalSnapshot(
    reason: string,
    patients: Patient[],
    visits: VisitRecord[],
    tombstones: TombstoneRecord[],
    customFormulas: FormulaTemplate[]
  ): Promise<LocalSnapshot | null>;
  listLocalSnapshots(): Promise<LocalSnapshot[]>;
  deleteLocalSnapshot(snapshotId: string): Promise<LocalSnapshot[]>;

  getStorageStats(
    patients: Patient[],
    visits: VisitRecord[],
    tombstones: TombstoneRecord[],
    customFormulas: FormulaTemplate[]
  ): Promise<StorageStats>;

  // 统一 ZIP 混合包导出导入（app.db + assets/*）
  exportWholeBundle(options?: { includeCustomFormulas?: boolean }): Promise<Blob>;
  importWholeBundle(
    zipBlob: Blob,
    options?: { includeCustomFormulas?: boolean }
  ): Promise<WholeBundleImportResult>;

  // IndexedDB → SQLite 迁移状态与旧库安全手动清理
  getMigrationStatus(): Promise<MigrationStatus>;
  clearLegacyIndexedDb(): Promise<boolean>;
}

let activeAdapterPromise: Promise<IStorageAdapter> | null = null;
let resolvedAdapter: IStorageAdapter | null = null;

export const detectRecommendedPlatform = async (): Promise<
  'tauri-native' | 'capacitor-native' | 'wx-miniprogram' | 'web-sqlite-opfs' | 'web-indexeddb'
> => {
  try {
    if (isTauri()) {
      return 'tauri-native';
    }
  } catch {
    // ignore
  }

  try {
    if (Capacitor.isNativePlatform()) {
      return 'capacitor-native';
    }
  } catch {
    // ignore
  }

  try {
    const g = globalThis as unknown as {
      wx?: { env?: { USER_DATA_PATH?: string }; getFileSystemManager?: unknown };
    };
    if (
      g?.wx &&
      typeof g.wx.env?.USER_DATA_PATH === 'string' &&
      g.wx.env.USER_DATA_PATH.length > 0 &&
      typeof g.wx.getFileSystemManager === 'function'
    ) {
      return 'wx-miniprogram';
    }
  } catch {
    // ignore
  }

  if (isWeChatBrowser()) {
    return 'web-indexeddb';
  }

  if (await isOpfsSupported()) {
    return 'web-sqlite-opfs';
  }

  return 'web-indexeddb';
};

export const initStorageAdapter = async (
  options?: InitAdapterOptions
): Promise<IStorageAdapter> => {
  if (resolvedAdapter) {
    return resolvedAdapter;
  }
  if (activeAdapterPromise) {
    return activeAdapterPromise;
  }

  activeAdapterPromise = (async () => {
    const platform = await detectRecommendedPlatform();

    if (platform === 'tauri-native') {
      try {
        const { TauriSqliteAdapter } = await import('./adapter-sqlite-tauri');
        const adapter = new TauriSqliteAdapter();
        await adapter.init(options);
        resolvedAdapter = adapter;
        return adapter;
      } catch (err) {
        console.warn('Tauri native SQLite adapter init failed, falling back:', err);
      }
    }

    if (platform === 'capacitor-native') {
      try {
        const { CapacitorSqliteAdapter } = await import('./adapter-sqlite-capacitor');
        const adapter = new CapacitorSqliteAdapter();
        await adapter.init(options);
        resolvedAdapter = adapter;
        return adapter;
      } catch (err) {
        console.warn('Capacitor SQLite adapter init failed, falling back to IndexedDB:', err);
      }
    }

    if (platform === 'wx-miniprogram') {
      try {
        const { WxMiniProgramStorageAdapter } = await import('./adapter-wx-miniprogram');
        const adapter = new WxMiniProgramStorageAdapter();
        await adapter.init(options);
        resolvedAdapter = adapter;
        return adapter;
      } catch (err) {
        console.warn('WeChat MiniProgram sandbox init failed, falling back:', err);
      }
    }

    if (platform === 'web-sqlite-opfs') {
      try {
        const { WebSqliteOpfsAdapter } = await import('./adapter-sqlite-web');
        const adapter = new WebSqliteOpfsAdapter();
        await adapter.init(options);
        resolvedAdapter = adapter;
        return adapter;
      } catch (err) {
        console.warn('Web sqlite-wasm + OPFS unavailable, downgrading to IndexedDB:', err);
      }
    }

    const { IndexedDbStorageAdapter } = await import('./adapter-indexeddb');
    const fallback = new IndexedDbStorageAdapter();
    await fallback.init(options);
    resolvedAdapter = fallback;
    return fallback;
  })();

  return activeAdapterPromise;
};

export const getStorageAdapterSync = (): IStorageAdapter | null => resolvedAdapter;

export const resetStorageAdapterForTests = () => {
  activeAdapterPromise = null;
  resolvedAdapter = null;
};
