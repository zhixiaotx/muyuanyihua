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

const idbGetOne = <T>(db: IDBDatabase, storeName: string, key: string): Promise<T | null> =>
  new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.get(key);
    req.onsuccess = () => resolve((req.result as T) ?? null);
    req.onerror = () => reject(req.error);
  });

const idbPutOne = (db: IDBDatabase, storeName: string, item: unknown): Promise<void> =>
  new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

const idbDeleteOne = (db: IDBDatabase, storeName: string, key: string): Promise<void> =>
  new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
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

export class IndexedDbStorageAdapter implements IStorageAdapter {
  private _engineId: StorageEngineId = 'indexeddb';
  private assetCache = new Map<string, Blob>();

  get engineId(): StorageEngineId {
    return this._engineId;
  }

  get engineLabel(): string {
    return this._engineId === 'indexeddb'
      ? 'IndexedDB 大容量库（兼容/降级模式）'
      : 'LocalStorage 兼容模式';
  }

  async init(_options?: InitAdapterOptions): Promise<void> {
    try {
      await openDatabase();
      this._engineId = 'indexeddb';
    } catch {
      this._engineId = 'localstorage';
    }
  }

  async loadAll(): Promise<DatabaseLoadResult> {
    const now = Date.now();
    try {
      const db = await openDatabase();
      this._engineId = 'indexeddb';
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
          engineLabel: this.engineLabel,
        };
      }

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
        engineLabel: this.engineLabel,
      };
    } catch (err) {
      console.warn('IndexedDB unavailable, falling back to localStorage:', err);
      this._engineId = 'localstorage';
      const legacy = safeReadLegacyLocalStorage();
      return {
        patients: normalizePatients(legacy.patients || INITIAL_PATIENTS, now),
        visits: normalizeVisits(legacy.visits || INITIAL_VISITS, now),
        customFormulas: legacy.customFormulas || [],
        tombstones: [],
        engine: 'localstorage',
        engineLabel: this.engineLabel,
      };
    }
  }

  async saveAll(
    patients: Patient[],
    visits: VisitRecord[],
    tombstones: TombstoneRecord[],
    customFormulas: FormulaTemplate[] = []
  ): Promise<void> {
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
      // Expected when storing many HD images
    }
  }

  async listPatients(): Promise<Patient[]> {
    const db = await openDatabase();
    return idbGetAll<Patient>(db, STORE_PATIENTS);
  }

  async getPatient(id: string): Promise<Patient | null> {
    const db = await openDatabase();
    return idbGetOne<Patient>(db, STORE_PATIENTS, id);
  }

  async savePatient(p: Patient): Promise<void> {
    const db = await openDatabase();
    await enqueueWrite(() => idbPutOne(db, STORE_PATIENTS, p));
  }

  async deletePatient(id: string): Promise<void> {
    const db = await openDatabase();
    await enqueueWrite(() => idbDeleteOne(db, STORE_PATIENTS, id));
  }

  async listVisits(patientId?: string): Promise<VisitRecord[]> {
    const db = await openDatabase();
    const all = (await idbGetAll<VisitRecord>(db, STORE_VISITS)).map(normalizeVisitRecord);
    return patientId ? all.filter((v) => v.patientId === patientId) : all;
  }

  async saveVisit(v: VisitRecord): Promise<void> {
    const db = await openDatabase();
    await enqueueWrite(() => idbPutOne(db, STORE_VISITS, normalizeVisitRecord(v)));
  }

  async deleteVisit(id: string): Promise<void> {
    const db = await openDatabase();
    await enqueueWrite(() => idbDeleteOne(db, STORE_VISITS, id));
  }

  async listCustomFormulas(): Promise<FormulaTemplate[]> {
    const db = await openDatabase();
    if (!db.objectStoreNames.contains(STORE_CUSTOM_FORMULAS)) return [];
    const list = await idbGetAll<FormulaTemplate>(db, STORE_CUSTOM_FORMULAS);
    return list.map((f, idx) => normalizeFormulaTemplate(f, idx));
  }

  async saveFormula(f: FormulaTemplate): Promise<void> {
    const db = await openDatabase();
    if (!db.objectStoreNames.contains(STORE_CUSTOM_FORMULAS)) return;
    await enqueueWrite(() => idbPutOne(db, STORE_CUSTOM_FORMULAS, normalizeFormulaTemplate(f, 0)));
  }

  async deleteFormula(id: string): Promise<void> {
    const db = await openDatabase();
    if (!db.objectStoreNames.contains(STORE_CUSTOM_FORMULAS)) return;
    await enqueueWrite(() => idbDeleteOne(db, STORE_CUSTOM_FORMULAS, id));
  }

  async saveImageBlob(blob: Blob): Promise<{ hash: string; mime: string }> {
    const hash = await computeSha256Blob(blob);
    const mime = blob.type || 'image/jpeg';
    this.assetCache.set(hash, blob);
    return { hash, mime };
  }

  async getImageBlob(hash: string): Promise<Blob | null> {
    return this.assetCache.get(hash) || null;
  }

  async getImageDataUrl(hash: string): Promise<string | null> {
    const blob = this.assetCache.get(hash);
    if (!blob) return null;
    return blobToDataUrl(blob);
  }

  async deleteImage(hash: string): Promise<void> {
    this.assetCache.delete(hash);
  }

  async loadCloudSyncConfig(): Promise<CloudSyncConfig> {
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
  }

  async saveCloudSyncConfig(config: CloudSyncConfig): Promise<void> {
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
  }

  async loadSyncLogs(): Promise<SyncLogEntry[]> {
    try {
      const db = await openDatabase();
      const logs = await idbGetMeta<SyncLogEntry[]>(db, 'sync_logs');
      return Array.isArray(logs) ? logs : [];
    } catch {
      return [];
    }
  }

  async appendSyncLog(entry: SyncLogEntry): Promise<SyncLogEntry[]> {
    const existing = await this.loadSyncLogs();
    const next = [entry, ...existing].slice(0, MAX_SYNC_LOGS);
    try {
      const db = await openDatabase();
      await enqueueWrite(() => idbPutMeta(db, 'sync_logs', next));
    } catch {
      // ignore
    }
    return next;
  }

  async clearSyncLogs(): Promise<void> {
    try {
      const db = await openDatabase();
      await enqueueWrite(() => idbPutMeta(db, 'sync_logs', []));
    } catch {
      // ignore
    }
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
  }

  async listLocalSnapshots(): Promise<LocalSnapshot[]> {
    try {
      const db = await openDatabase();
      const list = await idbGetAll<LocalSnapshot>(db, STORE_SNAPSHOTS);
      return list.sort((a, b) => b.createdAt - a.createdAt);
    } catch {
      return [];
    }
  }

  async deleteLocalSnapshot(snapshotId: string): Promise<LocalSnapshot[]> {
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
  }

  async getStorageStats(
    patients: Patient[],
    visits: VisitRecord[],
    tombstones: TombstoneRecord[],
    customFormulas: FormulaTemplate[] = []
  ): Promise<StorageStats> {
    const payloadJson = JSON.stringify({ patients, visits, customFormulas, tombstones });
    const payloadBytes = new Blob([payloadJson]).size;
    const imageCount =
      visits.reduce((sum, v) => sum + (v.images?.length || 0), 0) +
      countFormulaImages(customFormulas);

    let engine: StorageEngineId = this._engineId;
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
      engineLabel: this.engineLabel,
      patientCount: patients.length,
      visitCount: visits.length,
      formulaCount: customFormulas.length,
      imageCount,
      tombstoneCount: tombstones.length,
      snapshotCount,
      payloadBytes,
      quotaUsedBytes,
      quotaTotalBytes,
      legacyIndexedDbExists: false,
    };
  }

  async exportWholeBundle(options?: { includeCustomFormulas?: boolean }): Promise<Blob> {
    const includeFormulas = options?.includeCustomFormulas !== false;
    const data = await this.loadAll();
    const formulas = includeFormulas ? data.customFormulas : [];
    const zip = new JSZip();
    const assetsFolder = zip.folder('assets');
    const assetManifest: Record<string, string> = {};

    const storeAsset = async (dataUrl: string): Promise<{ hash: string; file: string; mime: string } | null> => {
      if (!dataUrl || !dataUrl.startsWith('data:')) return null;
      const blob = await dataUrlToBlob(dataUrl);
      const hash = await computeSha256Blob(blob);
      const mime = blob.type || 'image/jpeg';
      const file = `${hash}.${extensionFromMime(mime)}`;
      if (!assetManifest[hash] && assetsFolder) {
        assetsFolder.file(file, await blob.arrayBuffer());
        assetManifest[hash] = file;
      }
      return { hash, file, mime };
    };

    const packedVisits = [];
    for (const v of data.visits) {
      const clean = toCleanExportVisit(v);
      const refs: Array<{ section: string; hash: string; file: string; mime: string }> = [];
      const sec = v.sectionImages;
      if (sec && ((sec.exam?.length || 0) + (sec.diagnosis?.length || 0) + (sec.prescription?.length || 0) > 0)) {
        for (const u of sec.exam || []) {
          const r = await storeAsset(u);
          if (r) refs.push({ section: 'exam', ...r });
        }
        for (const u of sec.diagnosis || []) {
          const r = await storeAsset(u);
          if (r) refs.push({ section: 'diagnosis', ...r });
        }
        for (const u of sec.prescription || []) {
          const r = await storeAsset(u);
          if (r) refs.push({ section: 'prescription', ...r });
        }
      } else {
        for (const u of v.images || []) {
          const r = await storeAsset(u);
          if (r) refs.push({ section: 'legacy', ...r });
        }
      }
      packedVisits.push({
        ...clean,
        images: undefined,
        sectionImages: undefined,
        assetRefs: refs,
      });
    }

    const packedFormulas = [];
    for (const f of formulas) {
      const refs: Array<{ hash: string; file: string; mime: string }> = [];
      for (const u of f.images || []) {
        const r = await storeAsset(u);
        if (r) refs.push(r);
      }
      packedFormulas.push({
        ...f,
        images: undefined,
        assetRefs: refs,
      });
    }

    zip.file(
      'manifest.json',
      JSON.stringify(
        {
          schema: 'muyuan-bundle-v1',
          exportedAt: Date.now(),
          engine: this.engineId,
          patients: data.patients,
          visits: packedVisits,
          customFormulas: packedFormulas,
          tombstones: data.tombstones,
          assets: assetManifest,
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
    const manifestEntry = zip.file('manifest.json');
    if (!manifestEntry) {
      throw new Error('ZIP 包缺少 manifest.json 或数据库描述文件');
    }

    const manifest = JSON.parse(await manifestEntry.async('string')) as {
      patients?: Patient[];
      visits?: Array<
        VisitRecord & {
          assetRefs?:
            | Array<{ section: string; hash: string; file?: string; mime?: string }>
            | {
                exam?: Array<{ hash: string; mime?: string }>;
                diagnosis?: Array<{ hash: string; mime?: string }>;
                prescription?: Array<{ hash: string; mime?: string }>;
                legacy?: Array<{ hash: string; mime?: string }>;
              };
        }
      >;
      customFormulas?: Array<FormulaTemplate & { assetRefs?: Array<{ hash: string; file?: string; mime?: string }> }>;
      tombstones?: TombstoneRecord[];
    };

    const assetDataUrls = new Map<string, string>();
    let verifiedAssetCount = 0;
    let corruptedAssetCount = 0;

    for (const [entryPath, fileObj] of Object.entries(zip.files)) {
      if (fileObj.dir || !entryPath.startsWith('assets/')) continue;
      const filename = entryPath.slice('assets/'.length);
      const expectedHash = filename.replace(/\.[^.]+$/, '');
      const bytes = await fileObj.async('uint8array');
      const mime = sniffMimeFromBytes(bytes, filename);
      const blob = new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer], { type: mime });
      const actualHash = await computeSha256Blob(blob);
      if (expectedHash && /^[a-f0-9]{16,}$/i.test(expectedHash) && actualHash !== expectedHash) {
        corruptedAssetCount++;
        continue;
      }
      verifiedAssetCount++;
      assetDataUrls.set(actualHash, await blobToDataUrl(blob));
    }

    const expectedHashSet = new Set<string>();
    const restoredVisits: VisitRecord[] = (manifest.visits || []).map((rawVisit) => {
      const refsRaw = rawVisit.assetRefs;
      const refs: Array<{ section: string; hash: string }> = Array.isArray(refsRaw)
        ? refsRaw
        : refsRaw && typeof refsRaw === 'object'
          ? [
              ...(refsRaw.exam || []).map((r) => ({ section: 'exam', hash: r.hash })),
              ...(refsRaw.diagnosis || []).map((r) => ({ section: 'diagnosis', hash: r.hash })),
              ...(refsRaw.prescription || []).map((r) => ({ section: 'prescription', hash: r.hash })),
              ...(refsRaw.legacy || []).map((r) => ({ section: 'legacy', hash: r.hash })),
            ]
          : [];
      const exam: string[] = [];
      const diagnosis: string[] = [];
      const prescription: string[] = [];
      const legacy: string[] = [];

      for (const ref of refs) {
        if (ref.hash) expectedHashSet.add(ref.hash);
        const url = assetDataUrls.get(ref.hash);
        if (!url) continue;
        if (ref.section === 'exam') exam.push(url);
        else if (ref.section === 'diagnosis') diagnosis.push(url);
        else if (ref.section === 'prescription') prescription.push(url);
        else legacy.push(url);
      }

      const { assetRefs: _omit, ...rest } = rawVisit;
      const allImgs = [...exam, ...diagnosis, ...prescription, ...legacy];
      return normalizeVisitRecord({
        ...rest,
        images: allImgs.length > 0 ? allImgs : rawVisit.images || [],
        sectionImages:
          exam.length + diagnosis.length + prescription.length > 0
            ? { exam, diagnosis, prescription }
            : rawVisit.sectionImages,
      });
    });

    const restoredFormulas: FormulaTemplate[] = includeFormulas
      ? (manifest.customFormulas || []).map((rawFormula, idx) => {
          const refs = rawFormula.assetRefs || [];
          const imgs: string[] = [];
          for (const ref of refs) {
            if (ref.hash) expectedHashSet.add(ref.hash);
            const url = assetDataUrls.get(ref.hash);
            if (url) imgs.push(url);
          }
          const { assetRefs: _omit, ...rest } = rawFormula;
          return normalizeFormulaTemplate(
            {
              ...rest,
              images: imgs.length > 0 ? imgs : rawFormula.images || [],
            },
            idx
          );
        })
      : [];

    let missingAssetCount = 0;
    for (const h of expectedHashSet) {
      if (!assetDataUrls.has(h)) missingAssetCount++;
    }

    return {
      patients: Array.isArray(manifest.patients) ? manifest.patients : [],
      visits: restoredVisits,
      customFormulas: restoredFormulas,
      tombstones: Array.isArray(manifest.tombstones) ? manifest.tombstones : [],
      verifiedAssetCount,
      corruptedAssetCount,
      missingAssetCount,
    };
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
    return false;
  }
}
