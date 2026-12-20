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

const DB_NAME = 'muyuan_ehr_db_v2';
const DB_VERSION = 2;

const STORE_PATIENTS = 'patients';
const STORE_VISITS = 'visits';
const STORE_TOMBSTONES = 'tombstones';
const STORE_SNAPSHOTS = 'snapshots';
const STORE_META = 'meta';
const STORE_CUSTOM_FORMULAS = 'custom_formulas';

const LEGACY_PATIENTS_KEY = 'muyuan_patients_v1';
const LEGACY_VISITS_KEY = 'muyuan_visits_v1';
const LEGACY_CUSTOM_FORMULAS_KEY = 'muyuan_custom_formulas_v1';
const LEGACY_SYNC_CONFIG_KEY = 'muyuan_sync_config_v1';

const MAX_SNAPSHOTS = 15;
const MAX_SYNC_LOGS = 40;

export interface DatabaseLoadResult {
  patients: Patient[];
  visits: VisitRecord[];
  customFormulas: FormulaTemplate[];
  tombstones: TombstoneRecord[];
  engine: 'indexeddb' | 'localstorage';
}

export interface StorageStats {
  engine: 'indexeddb' | 'localstorage';
  patientCount: number;
  visitCount: number;
  formulaCount: number;
  imageCount: number;
  tombstoneCount: number;
  snapshotCount: number;
  payloadBytes: number;
  quotaUsedBytes?: number;
  quotaTotalBytes?: number;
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

// Serialize IndexedDB write sequences so concurrent edits never overwrite each other
let writeQueue: Promise<unknown> = Promise.resolve();
const enqueueWrite = <T>(task: () => Promise<T>): Promise<T> => {
  const next = writeQueue.then(task, task);
  writeQueue = next.catch(() => {});
  return next;
};

let cachedDbPromise: Promise<IDBDatabase> | null = null;

const openDatabase = (): Promise<IDBDatabase> => {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('IndexedDB unavailable'));
  }
  if (cachedDbPromise) {
    return cachedDbPromise;
  }

  cachedDbPromise = new Promise((resolve, reject) => {
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_PATIENTS)) {
          db.createObjectStore(STORE_PATIENTS, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_VISITS)) {
          const visitStore = db.createObjectStore(STORE_VISITS, { keyPath: 'id' });
          visitStore.createIndex('patientId', 'patientId', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_TOMBSTONES)) {
          db.createObjectStore(STORE_TOMBSTONES, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_SNAPSHOTS)) {
          db.createObjectStore(STORE_SNAPSHOTS, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_META)) {
          db.createObjectStore(STORE_META, { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains(STORE_CUSTOM_FORMULAS)) {
          db.createObjectStore(STORE_CUSTOM_FORMULAS, { keyPath: 'id' });
        }
      };

      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          db.close();
          cachedDbPromise = null;
        };
        resolve(db);
      };

      request.onerror = () => {
        cachedDbPromise = null;
        reject(request.error || new Error('Failed to open IndexedDB'));
      };
    } catch (err) {
      cachedDbPromise = null;
      reject(err);
    }
  });

  return cachedDbPromise;
};

const idbGetAll = <T>(db: IDBDatabase, storeName: string): Promise<T[]> =>
  new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result as T[]) || []);
    req.onerror = () => reject(req.error);
  });

const idbGetMeta = <T>(db: IDBDatabase, key: string): Promise<T | null> =>
  new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_META, 'readonly');
    const store = tx.objectStore(STORE_META);
    const req = store.get(key);
    req.onsuccess = () => resolve((req.result?.value as T) ?? null);
    req.onerror = () => reject(req.error);
  });

const idbPutMeta = <T>(db: IDBDatabase, key: string, value: T): Promise<void> =>
  new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_META, 'readwrite');
    const store = tx.objectStore(STORE_META);
    store.put({ key, value });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

const idbReplaceStoreItems = (
  db: IDBDatabase,
  storeNames: { name: string; items: unknown[] }[],
  metaUpdates?: { key: string; value: unknown }[]
): Promise<void> =>
  new Promise((resolve, reject) => {
    const allStores = [
      ...storeNames.map((s) => s.name),
      ...(metaUpdates && metaUpdates.length > 0 ? [STORE_META] : []),
    ];
    const tx = db.transaction(Array.from(new Set(allStores)), 'readwrite');

    for (const target of storeNames) {
      const store = tx.objectStore(target.name);
      store.clear();
      for (const item of target.items) {
        store.put(item);
      }
    }

    if (metaUpdates) {
      const metaStore = tx.objectStore(STORE_META);
      for (const m of metaUpdates) {
        metaStore.put({ key: m.key, value: m.value });
      }
    }

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

const normalizePatients = (list: Patient[], fallbackTime: number): Patient[] =>
  list.map((p, idx) => ({
    ...p,
    createdAt: p.createdAt ?? fallbackTime - (list.length - idx) * 10,
    updatedAt: p.updatedAt ?? fallbackTime - (list.length - idx) * 10,
  }));

const normalizeVisits = (list: VisitRecord[], fallbackTime: number): VisitRecord[] =>
  list.map((v, idx) =>
    normalizeVisitRecord({
      ...v,
      createdAt: v.createdAt ?? fallbackTime - (list.length - idx) * 10,
      updatedAt: v.updatedAt ?? fallbackTime - (list.length - idx) * 10,
    })
  );

const safeReadLegacyLocalStorage = (): {
  patients: Patient[] | null;
  visits: VisitRecord[] | null;
  customFormulas: FormulaTemplate[] | null;
} => {
  try {
    const rawP = localStorage.getItem(LEGACY_PATIENTS_KEY);
    const rawV = localStorage.getItem(LEGACY_VISITS_KEY);
    const rawF = localStorage.getItem(LEGACY_CUSTOM_FORMULAS_KEY);
    const patients = rawP ? (JSON.parse(rawP) as Patient[]) : null;
    const visits = rawV ? (JSON.parse(rawV) as VisitRecord[]) : null;
    const customFormulas = rawF ? (JSON.parse(rawF) as FormulaTemplate[]) : null;
    return {
      patients: Array.isArray(patients) ? patients : null,
      visits: Array.isArray(visits) ? visits : null,
      customFormulas: Array.isArray(customFormulas)
        ? customFormulas.map((f, idx) => normalizeFormulaTemplate(f, idx))
        : null,
    };
  } catch {
    return { patients: null, visits: null, customFormulas: null };
  }
};

export const loadInitialDatabase = async (): Promise<DatabaseLoadResult> => {
  const now = Date.now();
  try {
    const db = await openDatabase();
    const hasFormulaStore = db.objectStoreNames.contains(STORE_CUSTOM_FORMULAS);
    const [migratedFlag, existingPatients, existingVisits, existingTombstones, existingFormulas] =
      await Promise.all([
        idbGetMeta<boolean>(db, 'migrated_v1'),
        idbGetAll<Patient>(db, STORE_PATIENTS),
        idbGetAll<VisitRecord>(db, STORE_VISITS),
        idbGetAll<TombstoneRecord>(db, STORE_TOMBSTONES),
        hasFormulaStore
          ? idbGetAll<FormulaTemplate>(db, STORE_CUSTOM_FORMULAS)
          : Promise.resolve<FormulaTemplate[]>([]),
      ]);

    if (
      migratedFlag ||
      existingPatients.length > 0 ||
      existingVisits.length > 0 ||
      existingFormulas.length > 0
    ) {
      const sortedPatients = [...existingPatients].sort(
        (a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)
      );
      const sortedVisits = existingVisits
        .map(normalizeVisitRecord)
        .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      const sortedFormulas = existingFormulas
        .map((f, idx) => normalizeFormulaTemplate(f, idx))
        .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      return {
        patients: sortedPatients,
        visits: sortedVisits,
        customFormulas: sortedFormulas,
        tombstones: existingTombstones,
        engine: 'indexeddb',
      };
    }

    // One-time migration from legacy localStorage or seed mockData
    const legacy = safeReadLegacyLocalStorage();
    const seedPatients = normalizePatients(legacy.patients || INITIAL_PATIENTS, now);
    const seedVisits = normalizeVisits(legacy.visits || INITIAL_VISITS, now);
    const seedFormulas = legacy.customFormulas || [];

    await enqueueWrite(() =>
      idbReplaceStoreItems(
        db,
        [
          { name: STORE_PATIENTS, items: seedPatients },
          { name: STORE_VISITS, items: seedVisits },
          { name: STORE_TOMBSTONES, items: [] },
          ...(hasFormulaStore ? [{ name: STORE_CUSTOM_FORMULAS, items: seedFormulas }] : []),
        ],
        [{ key: 'migrated_v1', value: true }]
      )
    );

    return {
      patients: seedPatients,
      visits: seedVisits,
      customFormulas: seedFormulas,
      tombstones: [],
      engine: 'indexeddb',
    };
  } catch (err) {
    console.warn('IndexedDB unavailable, falling back to localStorage:', err);
    const legacy = safeReadLegacyLocalStorage();
    return {
      patients: normalizePatients(legacy.patients || INITIAL_PATIENTS, now),
      visits: normalizeVisits(legacy.visits || INITIAL_VISITS, now),
      customFormulas: legacy.customFormulas || [],
      tombstones: [],
      engine: 'localstorage',
    };
  }
};

export const saveDatabaseState = async (
  patients: Patient[],
  visits: VisitRecord[],
  tombstones: TombstoneRecord[],
  customFormulas: FormulaTemplate[] = []
): Promise<void> => {
  // Prune tombstones older than 90 days to keep metadata compact
  const cutoff = Date.now() - 90 * 24 * 60 * 60 * 1000;
  const prunedTombstones = tombstones.filter((t) => t.deletedAt >= cutoff);

  const normalizedVisits = visits.map(normalizeVisitRecord);
  const normalizedFormulas = customFormulas.map((f, idx) => normalizeFormulaTemplate(f, idx));
  try {
    const db = await openDatabase();
    const hasFormulaStore = db.objectStoreNames.contains(STORE_CUSTOM_FORMULAS);
    await enqueueWrite(() =>
      idbReplaceStoreItems(
        db,
        [
          { name: STORE_PATIENTS, items: patients },
          { name: STORE_VISITS, items: normalizedVisits },
          { name: STORE_TOMBSTONES, items: prunedTombstones },
          ...(hasFormulaStore ? [{ name: STORE_CUSTOM_FORMULAS, items: normalizedFormulas }] : []),
        ],
        [{ key: 'migrated_v1', value: true }]
      )
    );
  } catch (err) {
    console.warn('IndexedDB save failed, attempting compact localStorage fallback:', err);
  }

  // Best-effort mirror to localStorage only when compact (< 3.5 MB) for instant startup/compatibility
  try {
    const pJson = JSON.stringify(patients);
    const vJson = JSON.stringify(normalizedVisits);
    const fJson = JSON.stringify(normalizedFormulas);
    if (pJson.length + vJson.length + fJson.length < 3_500_000) {
      localStorage.setItem(LEGACY_PATIENTS_KEY, pJson);
      localStorage.setItem(LEGACY_VISITS_KEY, vJson);
      localStorage.setItem(LEGACY_CUSTOM_FORMULAS_KEY, fJson);
    }
  } catch {
    // Expected when storing many HD images; IndexedDB holds full data safely
  }
};

export const loadCloudSyncConfig = async (): Promise<CloudSyncConfig> => {
  const defaults = getDefaultSyncConfig();
  try {
    const db = await openDatabase();
    const saved = await idbGetMeta<Partial<CloudSyncConfig>>(db, 'sync_config');
    if (saved) {
      return {
        ...defaults,
        ...saved,
        webdav: { ...defaults.webdav, ...(saved.webdav || {}) },
        s3: { ...defaults.s3, ...(saved.s3 || {}) },
      };
    }
  } catch {
    // fallback below
  }

  try {
    const raw = localStorage.getItem(LEGACY_SYNC_CONFIG_KEY);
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
};

export const saveCloudSyncConfig = async (config: CloudSyncConfig): Promise<void> => {
  try {
    const db = await openDatabase();
    await enqueueWrite(() => idbPutMeta(db, 'sync_config', config));
  } catch {
    // fallback
  }
  try {
    localStorage.setItem(LEGACY_SYNC_CONFIG_KEY, JSON.stringify(config));
  } catch {
    // ignore
  }
};

export const loadSyncLogs = async (): Promise<SyncLogEntry[]> => {
  try {
    const db = await openDatabase();
    const logs = await idbGetMeta<SyncLogEntry[]>(db, 'sync_logs');
    return Array.isArray(logs) ? logs : [];
  } catch {
    return [];
  }
};

export const appendSyncLog = async (entry: SyncLogEntry): Promise<SyncLogEntry[]> => {
  const existing = await loadSyncLogs();
  const next = [entry, ...existing].slice(0, MAX_SYNC_LOGS);
  try {
    const db = await openDatabase();
    await enqueueWrite(() => idbPutMeta(db, 'sync_logs', next));
  } catch {
    // ignore
  }
  return next;
};

export const clearSyncLogs = async (): Promise<void> => {
  try {
    const db = await openDatabase();
    await enqueueWrite(() => idbPutMeta(db, 'sync_logs', []));
  } catch {
    // ignore
  }
};

export const createLocalSnapshot = async (
  reason: string,
  patients: Patient[],
  visits: VisitRecord[],
  tombstones: TombstoneRecord[],
  customFormulas: FormulaTemplate[] = []
): Promise<LocalSnapshot | null> => {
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
    const db = await openDatabase();
    const existing = await idbGetAll<LocalSnapshot>(db, STORE_SNAPSHOTS);
    const updated = [snapshot, ...existing.sort((a, b) => b.createdAt - a.createdAt)].slice(
      0,
      MAX_SNAPSHOTS
    );
    await enqueueWrite(() =>
      idbReplaceStoreItems(db, [{ name: STORE_SNAPSHOTS, items: updated }])
    );
    return snapshot;
  } catch {
    return null;
  }
};

export const listLocalSnapshots = async (): Promise<LocalSnapshot[]> => {
  try {
    const db = await openDatabase();
    const list = await idbGetAll<LocalSnapshot>(db, STORE_SNAPSHOTS);
    return list.sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    return [];
  }
};

export const deleteLocalSnapshot = async (snapshotId: string): Promise<LocalSnapshot[]> => {
  try {
    const db = await openDatabase();
    const existing = await idbGetAll<LocalSnapshot>(db, STORE_SNAPSHOTS);
    const remaining = existing
      .filter((s) => s.id !== snapshotId)
      .sort((a, b) => b.createdAt - a.createdAt);
    await enqueueWrite(() =>
      idbReplaceStoreItems(db, [{ name: STORE_SNAPSHOTS, items: remaining }])
    );
    return remaining;
  } catch {
    return [];
  }
};

export const getStorageStats = async (
  patients: Patient[],
  visits: VisitRecord[],
  tombstones: TombstoneRecord[],
  customFormulas: FormulaTemplate[] = []
): Promise<StorageStats> => {
  const payloadJson = JSON.stringify({ patients, visits, customFormulas, tombstones });
  const payloadBytes = new Blob([payloadJson]).size;
  const imageCount =
    visits.reduce((sum, v) => sum + (v.images?.length || 0), 0) +
    countFormulaImages(customFormulas);

  let engine: 'indexeddb' | 'localstorage' = 'indexeddb';
  let snapshotCount = 0;

  try {
    const db = await openDatabase();
    const snaps = await idbGetAll<LocalSnapshot>(db, STORE_SNAPSHOTS);
    snapshotCount = snaps.length;
  } catch {
    engine = 'localstorage';
  }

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
    engine,
    patientCount: patients.length,
    visitCount: visits.length,
    formulaCount: customFormulas.length,
    imageCount,
    tombstoneCount: tombstones.length,
    snapshotCount,
    payloadBytes,
    quotaUsedBytes,
    quotaTotalBytes,
  };
};
