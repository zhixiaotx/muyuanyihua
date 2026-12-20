import React, { useState, useEffect } from 'react';
import { Sparkles, Send, Bot, User, X, Loader2, BookOpen, Stethoscope, Settings, Key } from 'lucide-react';
import { Patient, VisitRecord } from '../types';
import { AiApiProfile, loadAiProfiles, loadActiveAiProfileId, saveActiveAiProfileId, saveAiProfiles } from '../utils/aiApiConfig';
import { AiSettingsModal } from './AiSettingsModal';

interface AIAssistantModalProps {
  isOpen: boolean;
  onClose: () => void;
  patient?: Patient;
  currentVisit?: VisitRecord;
}

interface Message {
  role: 'user' | 'assistant';
  content: string;
}

export const AIAssistantModal: React.FC<AIAssistantModalProps> = ({
  isOpen,
  onClose,
  patient,
  currentVisit
}) => {
  const [profiles, setProfiles] = useState<AiApiProfile[]>(loadAiProfiles);
  const [activeProfileId, setActiveProfileId] = useState<string>(loadActiveAiProfileId);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  const activeProfile = profiles.find(p => p.id === activeProfileId) || profiles[0];

  const [messages, setMessages] = useState<Message[]>([
    {
      role: 'assistant',
      content: '您好！我是沐源医话智能中医助手（灵感源自智能日记与多模型 AI 接口管理）。支持自由切换 Google、DeepSeek、硅基流动、千问等兼容 OpenAI 的大模型。请问有什么可以帮您的？'
    }
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [analyzingCase, setAnalyzingCase] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setProfiles(loadAiProfiles());
      setActiveProfileId(loadActiveAiProfileId());
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || loading) return;

    const userMsg = input.trim();
    setInput('');
    const newMessages = [...messages, { role: 'user' as const, content: userMsg }];
    setMessages(newMessages);
    setLoading(true);

    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: newMessages,
          apiConfig: activeProfile,
        })
      });
      const data = await res.json();
      if (data.success) {
        setMessages([...newMessages, { role: 'assistant', content: data.reply }]);
      } else {
        setMessages([...newMessages, { role: 'assistant', content: `抱歉，AI响应出错：${data.error || '未知错误'}` }]);
      }
    } catch (err: any) {
      setMessages([...newMessages, { role: 'assistant', content: `网络请求失败：${err.message || ''}` }]);
    } finally {
      setLoading(false);
    }
  };

  const handleAnalyzeCurrentCase = async () => {
    if (!patient && !currentVisit) {
      alert('当前没有选中患者或医案记录，请先在主界面录入或选择一位患者。');
      return;
    }
    setAnalyzingCase(true);
    try {
      const res = await fetch('/api/ai/analyze-case', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          patientInfo: patient,
          visitRecord: currentVisit,
          apiConfig: activeProfile,
        })
      });
      const data = await res.json();
      if (data.success) {
        setMessages(prev => [
          ...prev,
          { role: 'user', content: `✨ 请使用 [${activeProfile.name}] 对当前医案进行深度中医辨证论治分析。` },
          { role: 'assistant', content: data.analysis }
        ]);
      } else {
        alert(`分析失败: ${data.error}`);
      }
    } catch (err: any) {
      alert(`请求失败: ${err.message}`);
    } finally {
      setAnalyzingCase(false);
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-stretch justify-stretch bg-black/60 p-0 backdrop-blur-xs overflow-hidden">
        <div className="flex h-[100dvh] max-h-[100dvh] w-full max-w-none flex-col rounded-none bg-white shadow-none overflow-hidden border-0">
          {/* Header */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between bg-gradient-to-r from-emerald-800 to-teal-900 px-4 sm:px-6 py-3.5 sm:py-4 text-white gap-3">
            <div className="flex items-start sm:items-center space-x-3 w-full sm:w-auto min-w-0">
              <div className="rounded-lg bg-white/10 p-2 shrink-0 hidden sm:block">
                <Sparkles className="h-6 w-6 text-amber-300 animate-pulse" />
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="text-base sm:text-lg font-bold truncate">沐源医话智能中医助手</h2>
                <div className="flex flex-wrap items-center gap-1.5 mt-1">
                  <span className="text-[11px] sm:text-xs text-emerald-200">接口:</span>
                  <select
                    value={activeProfile?.id || activeProfileId}
                    onChange={e => {
                      const nextId = e.target.value;
                      setActiveProfileId(nextId);
                      saveActiveAiProfileId(nextId);
                      const updated = profiles.map(p => ({ ...p, isDefault: p.id === nextId }));
                      setProfiles(updated);
                      saveAiProfiles(updated);
                    }}
                    className="bg-emerald-950/80 text-amber-200 text-xs rounded-lg px-2 py-1 border border-emerald-700 focus:outline-hidden max-w-[160px] sm:max-w-xs truncate"
                  >
                    {profiles.map(p => (
                      <option key={p.id} value={p.id}>{p.name} ({p.modelName})</option>
                    ))}
                  </select>
                  <button
                    onClick={() => setIsSettingsOpen(true)}
                    className="flex items-center space-x-1 bg-white/15 hover:bg-white/25 text-white text-[11px] px-2.5 py-1 rounded-lg transition shrink-0"
                    title="管理多模型 API 接口秘钥"
                  >
                    <Settings className="w-3.5 h-3.5" />
                    <span>API设置</span>
                  </button>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between sm:justify-end w-full sm:w-auto space-x-2 pt-1 sm:pt-0 border-t border-emerald-700/60 sm:border-t-0">
              {patient && (
                <button
                  onClick={handleAnalyzeCurrentCase}
                  disabled={analyzingCase}
                  className="flex items-center space-x-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 px-3 py-1.5 text-xs font-medium text-white shadow-sm transition disabled:opacity-50 whitespace-nowrap"
                >
                  {analyzingCase ? <Loader2 className="h-4 w-4 animate-spin" /> : <Stethoscope className="h-4 w-4" />}
                  <span>一键辨证当前医案</span>
                </button>
              )}
              <button
                onClick={onClose}
                className="rounded-lg p-1.5 text-emerald-200 hover:bg-white/10 hover:text-white transition ml-auto sm:ml-0"
              >
                <X className="h-6 w-6" />
              </button>
            </div>
          </div>

          {/* Chat Body */}
          <div className="flex-1 overflow-y-auto p-6 space-y-4 bg-stone-50">
            {messages.map((msg, idx) => (
              <div
                key={idx}
                className={`flex items-start space-x-3 ${msg.role === 'user' ? 'flex-row-reverse space-x-reverse' : ''}`}
              >
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full shadow-sm ${
                    msg.role === 'user'
                      ? 'bg-emerald-700 text-white'
                      : 'bg-amber-100 text-amber-800 border border-amber-300'
                  }`}
                >
                  {msg.role === 'user' ? <User className="h-5 w-5" /> : <Bot className="h-5 w-5" />}
                </div>
                <div
                  className={`max-w-[80%] rounded-2xl px-4 py-3 text-sm leading-relaxed shadow-xs ${
                    msg.role === 'user'
                      ? 'bg-emerald-700 text-white rounded-tr-none'
                      : 'bg-white text-stone-800 border border-stone-200 rounded-tl-none whitespace-pre-wrap'
                  }`}
                >
                  {msg.content}
                </div>
              </div>
            ))}
            {loading && (
              <div className="flex items-center space-x-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-amber-100 text-amber-800 border border-amber-300">
                  <Bot className="h-5 w-5" />
                </div>
                <div className="flex items-center space-x-2 rounded-2xl bg-white px-4 py-3 text-stone-500 border border-stone-200 shadow-xs">
                  <Loader2 className="h-4 w-4 animate-spin text-emerald-700" />
                  <span className="text-xs">正在通过 [{activeProfile.name}] 检索医籍、推演病机...</span>
                </div>
              </div>
            )}
          </div>

          {/* Footer Input */}
          <form onSubmit={handleSend} className="border-t border-stone-200 bg-white p-4 flex items-center space-x-3">
            <input
              type="text"
              value={input}
              onChange={e => setInput(e.target.value)}
              placeholder={`输入您想咨询的中医病机、方剂配伍或加减疑问 (当前使用: ${activeProfile.name})...`}
              className="flex-1 rounded-xl border border-stone-300 px-4 py-2.5 text-sm focus:border-emerald-600 focus:outline-hidden focus:ring-1 focus:ring-emerald-600"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="flex items-center space-x-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 px-5 py-2.5 text-sm font-medium text-white shadow-md transition disabled:opacity-50"
            >
              <span>发送</span>
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      </div>

      <AiSettingsModal
        isOpen={isSettingsOpen}
        onClose={() => {
          setIsSettingsOpen(false);
          setProfiles(loadAiProfiles());
          setActiveProfileId(loadActiveAiProfileId());
        }}
      />
    </>
  );
};
