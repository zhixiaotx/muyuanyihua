import {
  deleteOpfsAsset,
  listOpfsAssetFiles,
  readOpfsAsset,
  writeOpfsAsset,
} from './opfsUtil';
import { AssetDriver, SqliteAdapterCore } from './sqliteAdapterCore';
import { StorageEngineId } from './storageAdapter';

export class WebSqliteOpfsAdapter extends SqliteAdapterCore {
  readonly engineId: StorageEngineId = 'sqlite-opfs';
  readonly engineLabel = 'SQLite-Wasm + OPFS（元数据与图片文件分离）';

  protected readonly assetDriver: AssetDriver = {
    writeAsset: async (hash, mime, blob) => {
      await writeOpfsAsset(hash, mime, blob);
    },
    readAsset: async (hash, mime) => {
      return readOpfsAsset(hash, mime);
    },
    deleteAsset: async (hash) => {
      await deleteOpfsAsset(hash);
    },
    listAssets: async () => {
      return listOpfsAssetFiles();
    },
  };
}
