import React, { useState, useEffect } from 'react';
import { Key, Plus, Trash2, Edit2, Check, X, Shield, Sparkles, Globe, Cpu } from 'lucide-react';
import { AiApiProfile, loadAiProfiles, saveAiProfiles, loadActiveAiProfileId, saveActiveAiProfileId } from '../utils/aiApiConfig';

interface AiSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onActiveProfileChanged?: () => void;
}

export const AiSettingsModal: React.FC<AiSettingsModalProps> = ({
  isOpen,
  onClose,
  onActiveProfileChanged,
}) => {
  const [profiles, setProfiles] = useState<AiApiProfile[]>(loadAiProfiles);
  const [activeId, setActiveId] = useState<string>(loadActiveAiProfileId);

  const [editingProfile, setEditingProfile] = useState<AiApiProfile | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setProfiles(loadAiProfiles());
      setActiveId(loadActiveAiProfileId());
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSelectActive = (id: string, sourceProfiles: AiApiProfile[] = profiles) => {
    setActiveId(id);
    saveActiveAiProfileId(id);
    const updated = sourceProfiles.map(p => ({ ...p, isDefault: p.id === id }));
    setProfiles(updated);
    saveAiProfiles(updated);
    if (onActiveProfileChanged) onActiveProfileChanged();
  };

  const handleDelete = (id: string) => {
    if (profiles.length <= 1) {
      alert('请至少保留一个 AI 接口配置。');
      return;
    }
    if (confirm('确定要删除这个 AI 接口配置吗？')) {
      const filtered = profiles.filter(p => p.id !== id);
      setProfiles(filtered);
      saveAiProfiles(filtered);
      if (activeId === id) {
        handleSelectActive(filtered[0].id, filtered);
      }
    }
  };

  const handleSaveProfile = (profile: AiApiProfile) => {
    const isExisting = profiles.some(p => p.id === profile.id);
    const updated = isExisting
      ? profiles.map(p => p.id === profile.id ? profile : p)
      : [...profiles, profile];
    setProfiles(updated);
    saveAiProfiles(updated);
    if (!isExisting || profile.isDefault || updated.length === 1) {
      handleSelectActive(profile.id, updated);
    }
    setEditingProfile(null);
    setIsCreating(false);
  };

  const startNew = () => {
    setEditingProfile({
      id: 'custom-' + Date.now(),
      name: '自定义 OpenAI 兼容接口',
      provider: 'openai-compatible',
      baseUrl: 'https://api.openai.com/v1',
      apiKey: '',
      modelName: 'gpt-4o',
      isDefault: false,
    });
    setIsCreating(true);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-stretch justify-stretch bg-black/60 p-0 backdrop-blur-xs overflow-hidden">
      <div className="flex h-[100dvh] max-h-[100dvh] w-full max-w-none flex-col rounded-none bg-white shadow-none overflow-hidden border-0">
        {/* Header */}
        <div className="flex items-center justify-between bg-gradient-to-r from-emerald-800 to-teal-900 px-4 sm:px-6 py-3.5 sm:py-4 text-white shrink-0">
          <div className="flex items-center space-x-3 min-w-0 pr-2">
            <div className="rounded-lg bg-white/10 p-2 shrink-0 hidden sm:block">
              <Key className="h-6 w-6 text-amber-300" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold truncate">多模型 AI 接口秘钥管理</h2>
              <p className="text-[11px] sm:text-xs text-emerald-200 truncate">支持 Google、DeepSeek、硅基流动、千问等接口（仅存本地，绝不上云）</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-emerald-200 hover:bg-white/10 hover:text-white transition shrink-0"
          >
            <X className="h-6 w-6" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 bg-stone-50">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between bg-emerald-50 border border-emerald-200 rounded-xl p-3.5 sm:p-4 text-xs text-emerald-900 gap-3">
            <div className="flex items-start sm:items-center space-x-2.5">
              <Shield className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5 sm:mt-0" />
              <span className="leading-relaxed">所有 API Key 与接口配置采用 <strong>纯本地存储 (LocalStorage)</strong>，绝不参与任何云端备份或导出文件，确保您的秘钥绝对安全。</span>
            </div>
            <button
              onClick={startNew}
              className="flex items-center space-x-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 px-3.5 py-2 text-xs font-medium text-white shadow-sm transition shrink-0 w-full sm:w-auto justify-center"
            >
              <Plus className="w-4 h-4" />
              <span>添加新接口</span>
            </button>
          </div>

          {editingProfile ? (
            <EditProfileForm
              initialProfile={editingProfile}
              onSave={handleSaveProfile}
              onCancel={() => { setEditingProfile(null); setIsCreating(false); }}
            />
          ) : (
            <div className="space-y-3">
              {profiles.map(prof => {
                const isActive = prof.id === activeId;
                return (
                  <div
                    key={prof.id}
                    className={`flex flex-col sm:flex-row items-start sm:items-center justify-between p-4 rounded-xl border transition bg-white shadow-xs gap-3 ${
                      isActive ? 'border-emerald-600 ring-1 ring-emerald-600 bg-emerald-50/40' : 'border-stone-200 hover:border-stone-300'
                    }`}
                  >
                    <div className="min-w-0 flex-1 pr-0 sm:pr-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-stone-900 text-sm">{prof.name}</span>
                        {isActive && (
                          <span className="bg-emerald-700 text-white text-[10px] px-2 py-0.5 rounded-full font-medium">当前启用</span>
                        )}
                        <span className="bg-stone-100 text-stone-600 text-[10px] px-2 py-0.5 rounded-full border border-stone-200">
                          {prof.provider === 'google' ? 'Google Gemini SDK' : 'OpenAI 兼容接口'}
                        </span>
                      </div>
                      <div className="text-xs text-stone-500 mt-1.5 space-y-1 truncate">
                        {prof.baseUrl && <p className="truncate">Base URL: <span className="text-stone-700">{prof.baseUrl}</span></p>}
                        <p className="truncate">模型: <code className="bg-stone-100 px-1.5 py-0.5 rounded text-stone-800">{prof.modelName}</code></p>
                        <p className="truncate">API Key: <span className="text-stone-700">{prof.apiKey ? '••••••••••••••••' : '<未填写秘钥>'}</span></p>
                      </div>
                    </div>

                    <div className="flex items-center space-x-2 shrink-0 w-full sm:w-auto justify-end pt-2 sm:pt-0 border-t border-stone-100 sm:border-t-0">
                      {!isActive && (
                        <button
                          onClick={() => handleSelectActive(prof.id)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-100 hover:bg-emerald-200 text-emerald-800 text-xs font-medium transition"
                        >
                          设为当前
                        </button>
                      )}
                      <button
                        onClick={() => setEditingProfile(prof)}
                        className="p-2 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-700 transition"
                        title="编辑"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDelete(prof.id)}
                        className="p-2 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 transition"
                        title="删除"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-stone-200 bg-white px-4 sm:px-6 py-3.5 sm:py-4 flex justify-end shrink-0">
          <button
            onClick={onClose}
            className="rounded-xl bg-stone-800 hover:bg-stone-900 px-6 py-2.5 text-sm font-medium text-white shadow-md transition w-full sm:w-auto"
          >
            完成并关闭
          </button>
        </div>
      </div>
    </div>
  );
};

interface EditProfileFormProps {
  initialProfile: AiApiProfile;
  onSave: (p: AiApiProfile) => void;
  onCancel: () => void;
}

const EditProfileForm: React.FC<EditProfileFormProps> = ({ initialProfile, onSave, onCancel }) => {
  const [form, setForm] = useState<AiApiProfile>(initialProfile);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      alert('请填写接口名称');
      return;
    }
    if (!form.modelName.trim()) {
      alert('请填写模型名称');
      return;
    }
    onSave(form);
  };

  return (
    <form onSubmit={handleSubmit} className="bg-white rounded-2xl border border-stone-200 p-4 sm:p-6 space-y-4 shadow-sm">
      <h3 className="text-base font-bold text-stone-800 flex items-center space-x-2">
        <Sparkles className="w-5 h-5 text-amber-500 shrink-0" />
        <span className="truncate">{initialProfile.id.startsWith('custom-') ? '添加自定义 AI 接口' : '编辑 AI 接口配置'}</span>
      </h3>

      <div>
        <label className="block text-xs font-semibold text-stone-700 mb-1">接口显示名称</label>
        <input
          type="text"
          value={form.name}
          onChange={e => setForm({ ...form, name: e.target.value })}
          placeholder="例如：DeepSeek 生产环境 / 硅基流动 Qwen"
          className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:outline-hidden"
          required
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold text-stone-700 mb-1">服务商类型</label>
          <select
            value={form.provider}
            onChange={e => {
              const val = e.target.value as 'google' | 'openai-compatible';
              setForm({
                ...form,
                provider: val,
                baseUrl: val === 'google' ? undefined : 'https://api.deepseek.com/v1',
                modelName: val === 'google' ? 'gemini-4-hydrogen' : 'deepseek-chat',
              });
            }}
            className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:outline-hidden bg-white"
          >
            <option value="google">Google Gemini (官方 SDK)</option>
            <option value="openai-compatible">OpenAI 兼容接口 (DeepSeek / 硅基流动 / 千问 / GPT / 自定义)</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-stone-700 mb-1">模型名称 (Model ID)</label>
          <input
            type="text"
            value={form.modelName}
            onChange={e => setForm({ ...form, modelName: e.target.value })}
            placeholder="例如 gemini-4-hydrogen / deepseek-chat"
            className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:outline-hidden"
            required
          />
        </div>
      </div>

      {form.provider === 'openai-compatible' && (
        <div>
          <label className="block text-xs font-semibold text-stone-700 mb-1">API Base URL (接口网关地址)</label>
          <input
            type="text"
            value={form.baseUrl || ''}
            onChange={e => setForm({ ...form, baseUrl: e.target.value })}
            placeholder="例如 https://api.deepseek.com/v1"
            className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:outline-hidden"
            required
          />
        </div>
      )}

      <div>
        <label className="block text-xs font-semibold text-stone-700 mb-1">API Key (秘钥)</label>
        <input
          type="password"
          value={form.apiKey}
          onChange={e => setForm({ ...form, apiKey: e.target.value })}
          placeholder="请输入您的 API Key (仅保存在本地浏览器)"
          className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:outline-hidden"
        />
        <p className="text-[11px] text-stone-500 mt-1">留空时将尝试读取系统环境变量中的通用 Key。</p>
      </div>

      <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-3">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-xl bg-stone-100 hover:bg-stone-200 px-5 py-2.5 text-xs font-medium text-stone-700 transition w-full sm:w-auto"
        >
          取消
        </button>
        <button
          type="submit"
          className="rounded-xl bg-emerald-700 hover:bg-emerald-800 px-6 py-2.5 text-xs font-medium text-white shadow-md transition w-full sm:w-auto"
        >
          保存配置
        </button>
      </div>
    </form>
  );
};
