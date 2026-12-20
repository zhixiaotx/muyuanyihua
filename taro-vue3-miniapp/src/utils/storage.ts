import Taro from '@tarojs/taro';
import type { MiniBundle, MiniFormula, MiniPatient, MiniVisit } from '../types/ehr';

const KEY_PATIENTS = 'muyuan_mini_patients_v1';
const KEY_VISITS = 'muyuan_mini_visits_v1';
const KEY_FORMULAS = 'muyuan_mini_formulas_v1';
const KEY_ASSETS_INDEX = 'muyuan_mini_assets_index_v1';

const isWeapp = () => process.env.TARO_ENV === 'weapp';

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = Taro.getStorageSync(key);
    if (!raw) return fallback;
    return typeof raw === 'string' ? JSON.parse(raw) : (raw as T);
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  Taro.setStorageSync(key, JSON.stringify(value));
}

export function listPatients(): MiniPatient[] {
  return readJson<MiniPatient[]>(KEY_PATIENTS, []);
}

export function savePatient(patient: MiniPatient): MiniPatient[] {
  const list = listPatients();
  const idx = list.findIndex((p) => p.id === patient.id);
  const next = { ...patient, updatedAt: Date.now() };
  if (idx >= 0) list[idx] = next;
  else list.unshift(next);
  writeJson(KEY_PATIENTS, list);
  return list;
}

export function listVisits(): MiniVisit[] {
  return readJson<MiniVisit[]>(KEY_VISITS, []);
}

export function saveVisit(visit: MiniVisit): MiniVisit[] {
  const list = listVisits();
  const idx = list.findIndex((v) => v.id === visit.id);
  const next = { ...visit, updatedAt: Date.now() };
  if (idx >= 0) list[idx] = next;
  else list.unshift(next);
  writeJson(KEY_VISITS, list);
  return list;
}

export function listCustomFormulas(): MiniFormula[] {
  return readJson<MiniFormula[]>(KEY_FORMULAS, []);
}

export function saveCustomFormula(formula: MiniFormula): MiniFormula[] {
  const list = listCustomFormulas();
  const idx = list.findIndex((f) => f.id === formula.id);
  const next = { ...formula, isCustom: true, updatedAt: Date.now() };
  if (idx >= 0) list[idx] = next;
  else list.unshift(next);
  writeJson(KEY_FORMULAS, list);
  return list;
}

/**
 * 统一跨端图片落盘（微信小程序写入 wx.env.USER_DATA_PATH/assets/，H5 保留对象路径/Base64 索引）
 * 与主项目 storageApi（表存哈希、文件存 assets/）保持同一架构理念。
 */
export function saveMediaAssetFromTempPath(tempFilePath: string): Promise<string> {
  return new Promise((resolve) => {
    const assetIndex = readJson<Record<string, string>>(KEY_ASSETS_INDEX, {});
    const stamp = `asset_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    if (isWeapp()) {
      try {
        const fs = Taro.getFileSystemManager();
        const userDir = (Taro.env && Taro.env.USER_DATA_PATH) || '';
        const assetsDir = `${userDir}/assets`;
        try {
          fs.mkdirSync(assetsDir, true);
        } catch {
          // 目录已存在时忽略
        }
        const extMatch = tempFilePath.match(/\.(jpg|jpeg|png|webp|gif)$/i);
        const ext = extMatch ? extMatch[1].toLowerCase() : 'jpg';
        const destPath = `${assetsDir}/${stamp}.${ext}`;
        fs.saveFile({
          tempFilePath,
          filePath: destPath,
          success: (res) => {
            assetIndex[stamp] = res.savedFilePath || destPath;
            writeJson(KEY_ASSETS_INDEX, assetIndex);
            resolve(stamp);
          },
          fail: () => {
            assetIndex[stamp] = tempFilePath;
            writeJson(KEY_ASSETS_INDEX, assetIndex);
            resolve(stamp);
          },
        });
        return;
      } catch {
        // 降级记录临时路径
      }
    }

    assetIndex[stamp] = tempFilePath;
    writeJson(KEY_ASSETS_INDEX, assetIndex);
    resolve(stamp);
  });
}

export function resolveMediaAssetUrl(assetId: string): string {
  const assetIndex = readJson<Record<string, string>>(KEY_ASSETS_INDEX, {});
  return assetIndex[assetId] || assetId;
}

export function getStorageStats() {
  const assetIndex = readJson<Record<string, string>>(KEY_ASSETS_INDEX, {});
  return {
    env: isWeapp() ? '微信小程序 (USER_DATA_PATH/assets)' : 'H5 浏览器 (localStorage 索引)',
    patients: listPatients().length,
    visits: listVisits().length,
    customFormulas: listCustomFormulas().length,
    assets: Object.keys(assetIndex).length,
  };
}

export function exportBundleJson(): string {
  const bundle: MiniBundle = {
    schemaVersion: 2,
    exportedAt: Date.now(),
    platform: isWeapp() ? 'taro-weapp' : 'taro-h5',
    patients: listPatients(),
    visits: listVisits(),
    customFormulas: listCustomFormulas(),
  };
  return JSON.stringify(bundle, null, 2);
}

export function importBundleJson(rawJson: string): { patients: number; visits: number; formulas: number } {
  const parsed = JSON.parse(rawJson) as Partial<MiniBundle>;
  if (Array.isArray(parsed.patients)) writeJson(KEY_PATIENTS, parsed.patients);
  if (Array.isArray(parsed.visits)) writeJson(KEY_VISITS, parsed.visits);
  if (Array.isArray(parsed.customFormulas)) writeJson(KEY_FORMULAS, parsed.customFormulas);
  return {
    patients: Array.isArray(parsed.patients) ? parsed.patients.length : 0,
    visits: Array.isArray(parsed.visits) ? parsed.visits.length : 0,
    formulas: Array.isArray(parsed.customFormulas) ? parsed.customFormulas.length : 0,
  };
}
