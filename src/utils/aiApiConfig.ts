export interface AiApiProfile {
  id: string;
  name: string;
  provider: 'google' | 'openai-compatible';
  baseUrl?: string;
  apiKey: string;
  modelName: string;
  isDefault: boolean;
}

export const DEFAULT_AI_PROFILES: AiApiProfile[] = [
  {
    id: 'default-google',
    name: 'Google Gemini (默认)',
    provider: 'google',
    apiKey: '',
    modelName: 'gemini-4-hydrogen',
    isDefault: true,
  },
  {
    id: 'default-deepseek',
    name: 'DeepSeek (深度求索)',
    provider: 'openai-compatible',
    baseUrl: 'https://api.deepseek.com/v1',
    apiKey: '',
    modelName: 'deepseek-chat',
    isDefault: false,
  },
  {
    id: 'default-siliconflow',
    name: '硅基流动 (SiliconFlow)',
    provider: 'openai-compatible',
    baseUrl: 'https://api.siliconflow.cn/v1',
    apiKey: '',
    modelName: 'Qwen/Qwen2.5-72B-Instruct',
    isDefault: false,
  },
  {
    id: 'default-qwen',
    name: '通义千问 (阿里云DashScope)',
    provider: 'openai-compatible',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    apiKey: '',
    modelName: 'qwen-max',
    isDefault: false,
  },
];

const STORAGE_KEY = 'muyuan_ai_api_profiles_v1';
const ACTIVE_PROFILE_ID_KEY = 'muyuan_active_ai_profile_id_v1';

export const loadAiProfiles = (): AiApiProfile[] => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch {
    // ignore
  }
  return DEFAULT_AI_PROFILES;
};

export const saveAiProfiles = (profiles: AiApiProfile[]): void => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(profiles));
  } catch {
    // ignore
  }
};

export const loadActiveAiProfileId = (): string => {
  const profiles = loadAiProfiles();
  try {
    const saved = localStorage.getItem(ACTIVE_PROFILE_ID_KEY);
    if (saved && profiles.some(p => p.id === saved)) {
      return saved;
    }
  } catch {
    // ignore
  }
  const defaultProf = profiles.find(p => p.isDefault) || profiles[0];
  return defaultProf ? defaultProf.id : 'default-google';
};

export const saveActiveAiProfileId = (id: string): void => {
  try {
    localStorage.setItem(ACTIVE_PROFILE_ID_KEY, id);
  } catch {
    // ignore
  }
};
