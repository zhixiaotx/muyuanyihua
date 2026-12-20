import { invoke, isTauri } from '@tauri-apps/api/core';

export interface StorageInitInfo {
  platform: string;
  engineId: string;
  dbPath: string;
  assetsDir: string;
  schemaVersion: number;
}

export interface VuePatient {
  id: string;
  name: string;
  gender: string;
  age: number;
  phone: string;
  allergy: string;
  updatedAt: number;
}

const LS_KEY = 'muyuan_vue3_web_patients';

/**
 * Vue 3 + Vite + Tauri 2 统一存储桥接：
 * - 在 Tauri PC/Android 桌面或移动原生壳内：直接调用 Rust `src-tauri/src/lib.rs` 的 SQLite v2 + assets/ 命令
 * - 在纯浏览器预览环境：自动降级为 localStorage（可平滑接入 sqlite-wasm + OPFS）
 */
export const storageBridge = {
  isNativeTauri(): boolean {
    try {
      return isTauri();
    } catch {
      return false;
    }
  },

  async init(): Promise<StorageInitInfo> {
    if (this.isNativeTauri()) {
      return await invoke<StorageInitInfo>('storage_init');
    }
    return {
      platform: 'web',
      engineId: 'web-local-fallback',
      dbPath: 'localStorage',
      assetsDir: 'memory/opfs',
      schemaVersion: 2,
    };
  },

  async listPatients(): Promise<VuePatient[]> {
    if (this.isNativeTauri()) {
      const rows = await invoke<Array<Record<string, unknown>>>('storage_query', {
        sql: 'SELECT id, name, gender, age, phone, allergy, updatedAt FROM patients ORDER BY updatedAt DESC',
      });
      return rows.map((r) => ({
        id: String(r.id || ''),
        name: String(r.name || ''),
        gender: String(r.gender || '未知'),
        age: Number(r.age || 0),
        phone: String(r.phone || ''),
        allergy: String(r.allergy || ''),
        updatedAt: Number(r.updatedAt || 0),
      }));
    }
    try {
      const raw = localStorage.getItem(LS_KEY);
      return raw ? (JSON.parse(raw) as VuePatient[]) : [];
    } catch {
      return [];
    }
  },

  async savePatient(p: VuePatient): Promise<void> {
    if (this.isNativeTauri()) {
      await invoke('storage_exec', {
        sql: `INSERT OR REPLACE INTO patients (id, name, gender, age, phone, allergy, tagsJson, address, payloadJson, createdAt, updatedAt)
              VALUES (?, ?, ?, ?, ?, ?, '[]', '', ?, ?, ?)`,
        bind: [
          p.id,
          p.name,
          p.gender,
          p.age,
          p.phone,
          p.allergy,
          JSON.stringify(p),
          p.updatedAt,
          p.updatedAt,
        ],
      });
      return;
    }
    const list = await this.listPatients();
    const next = [p, ...list.filter((item) => item.id !== p.id)];
    localStorage.setItem(LS_KEY, JSON.stringify(next));
  },

  async saveAssetBase64(bytesB64: string, mimeType = 'image/webp') {
    if (this.isNativeTauri()) {
      return await invoke('storage_save_asset', { bytesB64, mimeType });
    }
    return { hash: 'web-only', mimeType, saved: false };
  },

  async exportToUserDir(filename: string, bytesB64: string): Promise<string | null> {
    if (this.isNativeTauri()) {
      return await invoke<string>('export_save_to_user_dir', { filename, bytesB64 });
    }
    return null;
  },

  async exportZipBundleBase64(): Promise<string | null> {
    if (this.isNativeTauri()) {
      return await invoke<string>('storage_export_zip');
    }
    return null;
  },
};
