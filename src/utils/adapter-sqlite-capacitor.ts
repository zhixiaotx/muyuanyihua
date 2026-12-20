import { Directory, Filesystem } from '@capacitor/filesystem';
import {
  ALL_MEDIA_EXTENSIONS,
  base64ToBlob,
  blobToBase64,
  extensionFromMime,
  mimeFromExtension,
} from './hashUtil';
import { AssetDriver, SqliteAdapterCore } from './sqliteAdapterCore';
import { StorageEngineId } from './storageAdapter';

const NATIVE_DB_PATH = 'muyuan_db/app.db';
const LEGACY_NATIVE_DB_PATH = 'muyuan_db/muyuan.db';
const NATIVE_ASSETS_DIR = 'muyuan_assets';

const uint8ToBase64 = (bytes: Uint8Array): string => {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
};

const base64ToUint8 = (b64: string): Uint8Array => {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
};

export class CapacitorSqliteAdapter extends SqliteAdapterCore {
  readonly engineId: StorageEngineId = 'sqlite-capacitor';
  readonly engineLabel = 'SQLite + 安卓私有文件目录（app.db 与 assets 分离）';

  protected readonly assetDriver: AssetDriver = {
    useExternalDbFile: true,
    readDbBytes: async () => {
      for (const dbPath of [NATIVE_DB_PATH, LEGACY_NATIVE_DB_PATH]) {
        try {
          const res = await Filesystem.readFile({
            path: dbPath,
            directory: Directory.Data,
          });
          if (typeof res.data === 'string' && res.data.length > 0) {
            return base64ToUint8(res.data);
          }
        } catch {
          // try legacy path
        }
      }
      return null;
    },
    writeDbBytes: async (bytes) => {
      await Filesystem.writeFile({
        path: NATIVE_DB_PATH,
        data: uint8ToBase64(bytes),
        directory: Directory.Data,
        recursive: true,
      });
    },
    writeAsset: async (hash, mime, blob) => {
      const filename = `${hash}.${extensionFromMime(mime)}`;
      const fullPath = `${NATIVE_ASSETS_DIR}/${filename}`;
      try {
        await Filesystem.stat({ path: fullPath, directory: Directory.Data });
        return;
      } catch {
        // file does not exist yet
      }
      const b64 = await blobToBase64(blob);
      await Filesystem.writeFile({
        path: fullPath,
        data: b64,
        directory: Directory.Data,
        recursive: true,
      });
    },
    readAsset: async (hash, mime) => {
      const candidates = [
        `${hash}.${extensionFromMime(mime)}`,
        ...ALL_MEDIA_EXTENSIONS.map((ext) => `${hash}.${ext}`),
      ];
      for (const name of Array.from(new Set(candidates))) {
        try {
          const res = await Filesystem.readFile({
            path: `${NATIVE_ASSETS_DIR}/${name}`,
            directory: Directory.Data,
          });
          if (typeof res.data === 'string') {
            return base64ToBlob(res.data, mime || mimeFromExtension(name));
          }
        } catch {
          // try next extension
        }
      }
      return null;
    },
    deleteAsset: async (hash) => {
      for (const ext of ALL_MEDIA_EXTENSIONS) {
        try {
          await Filesystem.deleteFile({
            path: `${NATIVE_ASSETS_DIR}/${hash}.${ext}`,
            directory: Directory.Data,
          });
        } catch {
          // ignore missing file
        }
      }
    },
    listAssets: async () => {
      try {
        const res = await Filesystem.readdir({
          path: NATIVE_ASSETS_DIR,
          directory: Directory.Data,
        });
        const out: Array<{
          name: string;
          hash: string;
          mime: string;
          size: number;
          blob: Blob;
        }> = [];
        for (const item of res.files) {
          const name = typeof item === 'string' ? item : item.name;
          if (!name) continue;
          const file = await Filesystem.readFile({
            path: `${NATIVE_ASSETS_DIR}/${name}`,
            directory: Directory.Data,
          });
          if (typeof file.data !== 'string') continue;
          const mime = mimeFromExtension(name);
          const blob = base64ToBlob(file.data, mime);
          out.push({
            name,
            hash: name.replace(/\.[^.]+$/, ''),
            mime,
            size: blob.size,
            blob,
          });
        }
        return out;
      } catch {
        return [];
      }
    },
  };
}
