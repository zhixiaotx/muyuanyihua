import { ALL_MEDIA_EXTENSIONS, extensionFromMime, mimeFromExtension } from './hashUtil';

const OPFS_APP_DIR = 'muyuan_ehr';
const OPFS_ASSETS_DIR = 'assets';
const OPFS_DB_FILENAME = 'app.db';
const OPFS_LEGACY_DB_FILENAME = 'muyuan.db';

export interface OpfsAssetEntry {
  name: string;
  hash: string;
  mime: string;
  size: number;
  blob: Blob;
}

export const isWeChatBrowser = (): boolean => {
  if (typeof navigator === 'undefined') return false;
  return /MicroMessenger/i.test(navigator.userAgent || '');
};

export const isOpfsSupported = async (): Promise<boolean> => {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return false;
  }
  if (isWeChatBrowser()) {
    return false;
  }
  if (!window.isSecureContext && !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(window.location.origin)) {
    return false;
  }
  if (!navigator.storage || typeof navigator.storage.getDirectory !== 'function') {
    return false;
  }
  try {
    const root = await navigator.storage.getDirectory();
    const appDir = await root.getDirectoryHandle(OPFS_APP_DIR, { create: true });
    await appDir.getDirectoryHandle(OPFS_ASSETS_DIR, { create: true });
    return true;
  } catch {
    return false;
  }
};

export const getOpfsAppDir = async (): Promise<FileSystemDirectoryHandle> => {
  const root = await navigator.storage.getDirectory();
  return root.getDirectoryHandle(OPFS_APP_DIR, { create: true });
};

export const getOpfsAssetsHandle = async (): Promise<FileSystemDirectoryHandle> => {
  const appDir = await getOpfsAppDir();
  return appDir.getDirectoryHandle(OPFS_ASSETS_DIR, { create: true });
};

const assetFilenameFor = (hash: string, mime?: string): string =>
  `${hash}.${extensionFromMime(mime)}`;

export const writeOpfsAsset = async (
  hash: string,
  mime: string,
  blob: Blob
): Promise<string> => {
  const dir = await getOpfsAssetsHandle();
  const filename = assetFilenameFor(hash, mime);
  try {
    await dir.getFileHandle(filename);
    // SHA-256 content-addressed file already exists -> natural deduplication
    return filename;
  } catch {
    const fileHandle = await dir.getFileHandle(filename, { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(blob);
    await writable.close();
    return filename;
  }
};

export const readOpfsAsset = async (
  hash: string,
  mime?: string
): Promise<Blob | null> => {
  try {
    const dir = await getOpfsAssetsHandle();
    const candidates = [
      assetFilenameFor(hash, mime),
      ...ALL_MEDIA_EXTENSIONS.map((ext) => `${hash}.${ext}`),
      hash,
    ];
    for (const name of Array.from(new Set(candidates))) {
      try {
        const handle = await dir.getFileHandle(name);
        const file = await handle.getFile();
        return file;
      } catch {
        // try next extension
      }
    }
    return null;
  } catch {
    return null;
  }
};

export const deleteOpfsAsset = async (hash: string): Promise<void> => {
  try {
    const dir = await getOpfsAssetsHandle();
    for (const ext of ALL_MEDIA_EXTENSIONS) {
      try {
        await dir.removeEntry(`${hash}.${ext}`);
      } catch {
        // ignore missing extension variant
      }
    }
    try {
      await dir.removeEntry(hash);
    } catch {
      // ignore
    }
  } catch {
    // ignore
  }
};

export const listOpfsAssetFiles = async (): Promise<OpfsAssetEntry[]> => {
  try {
    const dir = await getOpfsAssetsHandle();
    const entries: OpfsAssetEntry[] = [];
    const iterable = dir as unknown as {
      values?: () => AsyncIterable<FileSystemHandle>;
    };
    if (typeof iterable.values !== 'function') {
      return entries;
    }
    for await (const handle of iterable.values()) {
      if (handle.kind === 'file') {
        const file = await (handle as FileSystemFileHandle).getFile();
        const hash = handle.name.replace(/\.[^.]+$/, '');
        entries.push({
          name: handle.name,
          hash,
          mime: file.type || mimeFromExtension(handle.name),
          size: file.size,
          blob: file,
        });
      }
    }
    return entries;
  } catch {
    return [];
  }
};

export const clearOpfsAssets = async (): Promise<void> => {
  try {
    const appDir = await getOpfsAppDir();
    await appDir.removeEntry(OPFS_ASSETS_DIR, { recursive: true });
    await appDir.getDirectoryHandle(OPFS_ASSETS_DIR, { create: true });
  } catch {
    // ignore
  }
};

export const writeOpfsDbFile = async (bytes: Uint8Array): Promise<void> => {
  const appDir = await getOpfsAppDir();
  const handle = await appDir.getFileHandle(OPFS_DB_FILENAME, { create: true });
  const writable = await handle.createWritable();
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  await writable.write(copy.buffer);
  await writable.close();
};

export const readOpfsDbFile = async (): Promise<Uint8Array | null> => {
  try {
    const appDir = await getOpfsAppDir();
    for (const dbName of [OPFS_DB_FILENAME, OPFS_LEGACY_DB_FILENAME]) {
      try {
        const handle = await appDir.getFileHandle(dbName);
        const file = await handle.getFile();
        if (file.size > 0) {
          return new Uint8Array(await file.arrayBuffer());
        }
      } catch {
        // try next filename
      }
    }
    return null;
  } catch {
    return null;
  }
};
