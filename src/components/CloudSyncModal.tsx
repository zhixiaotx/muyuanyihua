import React, { useState, useEffect, useCallback } from 'react';
import { Capacitor } from '@capacitor/core';
import { isTauri } from '@tauri-apps/api/core';
import {
  X,
  Cloud,
  RefreshCw,
  HardDrive,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Lock,
  Eye,
  EyeOff,
  History,
  UploadCloud,
  DownloadCloud,
  Trash2,
  RotateCcw,
  Plus,
  Server,
  KeyRound,
  Activity,
} from 'lucide-react';
import {
  CloudSyncConfig,
  FormulaTemplate,
  LocalSnapshot,
  Patient,
  SyncLogEntry,
  SyncProvider,
  TombstoneRecord,
  VisitRecord,
} from '../types';
import {
  clearLegacyIndexedDbStorage,
  clearSyncLogs,
  createLocalSnapshot,
  deleteLocalSnapshot,
  getStorageStats,
  loadSyncLogs,
  listLocalSnapshots,
  saveCloudSyncConfig,
  StorageStats,
} from '../utils/storageEngine';
import { executeCloudSync, testCloudConnection } from '../utils/cloudSync';
import { countFormulaImages } from '../utils/formulaImport';
import { ConfirmModal } from './ConfirmModal';
import {
  IDLE_IMPORT_STATUS,
  ImportProgressBanner,
  ImportStatusState,
} from './ImportProgressBanner';

interface CloudSyncModalProps {
  patients: Patient[];
  visits: VisitRecord[];
  customFormulas?: FormulaTemplate[];
  tombstones: TombstoneRecord[];
  syncConfig: CloudSyncConfig;
  onUpdateSyncConfig: (next: CloudSyncConfig) => void;
  onApplySyncedDataset: (
    nextPatients: Patient[],
    nextVisits: VisitRecord[],
    nextTombstones: TombstoneRecord[],
    nextCustomFormulas?: FormulaTemplate[]
  ) => void;
  onClose: () => void;
}

type ModalTab = 'sync' | 'storage' | 'logs';

const formatBytes = (bytes?: number): string => {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
};

const formatTimestamp = (ts?: number): string => {
  if (!ts) return '尚未同步';
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
};

export const CloudSyncModal: React.FC<CloudSyncModalProps> = ({
  patients,
  visits,
  customFormulas = [],
  tombstones,
  syncConfig,
  onUpdateSyncConfig,
  onApplySyncedDataset,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<ModalTab>('sync');
  const [draftConfig, setDraftConfig] = useState<CloudSyncConfig>(syncConfig);
  const [showPassword, setShowPassword] = useState(false);
  const [showS3Secret, setShowS3Secret] = useState(false);
  const [showE2EEKey, setShowE2EEKey] = useState(false);

  const [isTesting, setIsTesting] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error' | 'info';
    title: string;
    detail?: string;
  } | null>(null);

  const [storageStats, setStorageStats] = useState<StorageStats | null>(null);
  const [snapshots, setSnapshots] = useState<LocalSnapshot[]>([]);
  const [syncLogs, setSyncLogs] = useState<SyncLogEntry[]>([]);
  const [pendingDeleteSnapshot, setPendingDeleteSnapshot] = useState<LocalSnapshot | null>(null);
  const [pendingRestoreSnapshot, setPendingRestoreSnapshot] = useState<LocalSnapshot | null>(null);
  const [pendingSyncConfirmMode, setPendingSyncConfirmMode] = useState<'push' | 'pull' | null>(null);
  const [pendingClearLogs, setPendingClearLogs] = useState(false);
  const [pendingClearLegacyIdb, setPendingClearLegacyIdb] = useState(false);
  const [includeFormulasInSnapshotBackup, setIncludeFormulasInSnapshotBackup] = useState(true);
  const [includeFormulasInSnapshotRestore, setIncludeFormulasInSnapshotRestore] = useState(true);
  const [syncProgressStatus, setSyncProgressStatus] = useState<ImportStatusState>(IDLE_IMPORT_STATUS);

  const customFormulaImagesCount = countFormulaImages(customFormulas);
  const syncExportFormulasEnabled = draftConfig.syncExportCustomFormulas !== false;
  const syncImportFormulasEnabled = draftConfig.syncImportCustomFormulas !== false;

  const isTauriApp = isTauri();
  const isNativeApk = Capacitor.isNativePlatform();
  const hasNativeWebDav = isNativeApk && Capacitor.isPluginAvailable('WebDavHttp');

  const refreshDiagnostics = useCallback(async () => {
    const [stats, snapList, logs] = await Promise.all([
      getStorageStats(patients, visits, tombstones, customFormulas),
      listLocalSnapshots(),
      loadSyncLogs(),
    ]);
    setStorageStats(stats);
    setSnapshots(snapList);
    setSyncLogs(logs);
  }, [patients, visits, tombstones, customFormulas]);

  useEffect(() => {
    refreshDiagnostics();
  }, [refreshDiagnostics]);

  const persistDraft = async (next: CloudSyncConfig) => {
    setDraftConfig(next);
    onUpdateSyncConfig(next);
    await saveCloudSyncConfig(next);
  };

  const handleSaveConfigOnly = async () => {
    await persistDraft(draftConfig);
    setFeedback({
      type: 'success',
      title: '同步配置已保存至本机安全数据库',
      detail: draftConfig.e2eeEnabled
        ? '端到端加密已开启，上传云端前将在本地使用 AES-256-GCM 加密。'
        : '您可以立即点击“测试连接”或“立即双向同步”。',
    });
  };

  const handleTestConnection = async () => {
    setIsTesting(true);
    setFeedback(null);
    await persistDraft(draftConfig);
    const res = await testCloudConnection(draftConfig);
    setFeedback({
      type: res.ok ? 'success' : 'error',
      title: res.ok ? '云端服务器连通正常' : '连接测试失败',
      detail: res.message,
    });
    await refreshDiagnostics();
    setIsTesting(false);
  };

  const executeRunSync = async (mode: 'bidirectional' | 'push' | 'pull') => {
    setIsSyncing(true);
    setFeedback(null);
    setSyncProgressStatus({
      phase: 'starting',
      progress: 8,
      title: mode === 'pull' ? '开始从云端导入恢复...' : mode === 'push' ? '开始上传云端备份...' : '开始云端双向同步...',
      detail: '正在保存当前配置并准备网络通道',
    });
    await persistDraft(draftConfig);

    const res = await executeCloudSync({
      config: draftConfig,
      mode,
      patients,
      visits,
      customFormulas,
      tombstones,
      onProgress: (prog) => {
        setSyncProgressStatus({
          phase: prog.phase,
          progress: prog.progress,
          title: prog.title,
          detail: prog.detail,
        });
      },
    });

    if (res.success) {
      if (res.changedLocal) {
        onApplySyncedDataset(res.patients, res.visits, res.tombstones, res.customFormulas);
      }
      setDraftConfig(res.updatedConfig);
      onUpdateSyncConfig(res.updatedConfig);
      setSyncProgressStatus({
        phase: 'success',
        progress: 100,
        title: res.message,
        detail: res.details,
      });
      setFeedback(null);
    } else {
      setSyncProgressStatus({
        phase: 'error',
        progress: 0,
        title: mode === 'pull' ? '云端导入失败' : '云端同步失败',
        detail: res.message,
      });
      setFeedback(null);
    }

    await refreshDiagnostics();
    setIsSyncing(false);
  };

  const handleRunSync = async (mode: 'bidirectional' | 'push' | 'pull') => {
    if (mode === 'push' || mode === 'pull') {
      setPendingSyncConfirmMode(mode);
      return;
    }
    await executeRunSync(mode);
  };

  const handleCreateManualSnapshot = async () => {
    const snap = await createLocalSnapshot(
      includeFormulasInSnapshotBackup ? '手动创建本机安全快照' : '手动创建本机快照（仅患者与医案）',
      patients,
      visits,
      tombstones,
      includeFormulasInSnapshotBackup ? customFormulas : []
    );
    if (snap) {
      setFeedback({
        type: 'success',
        title: '已创建本机时光机快照',
        detail: `记录 ${snap.patientCount} 位患者 / ${snap.visitCount} 诊 / ${snap.formulaCount || 0} 首方剂 / ${snap.imageCount} 张图（${formatBytes(snap.sizeBytes)}）`,
      });
      await refreshDiagnostics();
    }
  };

  const executeRestoreSnapshot = async (snap: LocalSnapshot) => {
    setFeedback(null);
    setSyncProgressStatus({
      phase: 'starting',
      progress: 20,
      title: '开始从本机快照恢复导入...',
      detail: `快照时间：${formatTimestamp(snap.createdAt)}`,
    });
    await new Promise<void>((resolve) => window.setTimeout(resolve, 40));

    try {
      setSyncProgressStatus({
        phase: 'parsing',
        progress: 58,
        title: '正在解析快照中的患者、医案与方剂...',
        detail: `快照体积 ${formatBytes(snap.sizeBytes)}`,
      });
      await new Promise<void>((resolve) => window.setTimeout(resolve, 40));

      const parsed = JSON.parse(snap.payloadJson);
      if (Array.isArray(parsed.patients) && Array.isArray(parsed.visits)) {
        const shouldRestoreFormulas =
          includeFormulasInSnapshotRestore && Array.isArray(parsed.customFormulas);
        setSyncProgressStatus({
          phase: 'importing',
          progress: 88,
          title: '正在写入恢复的数据到本地数据库...',
          detail: `正在恢复 ${parsed.patients.length} 位患者、${parsed.visits.length} 条医案`,
        });
        await new Promise<void>((resolve) => window.setTimeout(resolve, 40));

        onApplySyncedDataset(
          parsed.patients,
          parsed.visits,
          Array.isArray(parsed.tombstones) ? parsed.tombstones : [],
          shouldRestoreFormulas ? parsed.customFormulas : undefined
        );
        const doneDetail = shouldRestoreFormulas
          ? `已恢复至 ${formatTimestamp(snap.createdAt)} 的全部医案、方剂与图片。`
          : `已恢复至 ${formatTimestamp(snap.createdAt)} 的患者与医案（未勾选导入方剂，保留本机现有方剂）。`;
        setSyncProgressStatus({
          phase: 'success',
          progress: 100,
          title: '快照导入回滚成功',
          detail: doneDetail,
        });
        await refreshDiagnostics();
      } else {
        throw new Error('快照格式不完整，缺少患者或医案列表。');
      }
    } catch (err) {
      setSyncProgressStatus({
        phase: 'error',
        progress: 0,
        title: '快照导入失败',
        detail: err instanceof Error ? err.message : '该快照文件已损坏。',
      });
    }
  };

  const handleRestoreSnapshot = (snap: LocalSnapshot) => {
    setPendingRestoreSnapshot(snap);
  };

  const handleDeleteSnapshot = async (snapshotId: string) => {
    const remaining = await deleteLocalSnapshot(snapshotId);
    setSnapshots(remaining);
  };

  const handleClearLogs = async () => {
    await clearSyncLogs();
    setSyncLogs([]);
  };

  const handleConfirmClearLegacyIdb = async () => {
    const ok = await clearLegacyIndexedDbStorage();
    await refreshDiagnostics();
    setFeedback({
      type: ok ? 'success' : 'error',
      title: ok ? '已安全释放旧版 IndexedDB 冗余空间' : '清理旧版 IndexedDB 未完成',
      detail: ok
        ? '当前所有医案与图片均由新版 SQLite 引擎 + 独立去重图片资产目录承载。'
        : '旧版数据库可能仍被其他标签页占用，请关闭多余标签页后再试。',
    });
  };

  const setProvider = (provider: SyncProvider) => {
    setDraftConfig((prev) => ({ ...prev, provider }));
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-stretch justify-stretch p-0 overflow-hidden">
      <div className="bg-white rounded-none w-full h-[100dvh] max-w-none max-h-[100dvh] shadow-none overflow-hidden border-0 flex flex-col">
        {/* Header */}
        <div className="bg-emerald-900 text-white px-5 py-4 flex items-center justify-between gap-3 flex-shrink-0">
          <div className="flex items-center space-x-2.5 min-w-0">
            <Cloud className="w-5 h-5 text-amber-300 shrink-0" />
            <div className="min-w-0">
              <h3 className="text-base sm:text-lg font-bold truncate">本地大容量存储与云端加密同步中心</h3>
              <p className="text-[11px] text-emerald-200 truncate">
                WebDAV（坚果云 / Alist / NAS） · S3 / MinIO / R2 / OSS · AES-256-GCM 端到端加密
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-emerald-200 hover:text-white min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl transition shrink-0"
            aria-label="关闭同步中心"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="bg-slate-50 border-b border-slate-200 px-3 sm:px-6 py-2 sm:py-2.5 flex flex-wrap items-center gap-1.5 sm:gap-2 flex-shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('sync')}
            className={`px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-xl text-[11px] sm:text-xs font-bold transition whitespace-nowrap flex items-center space-x-1 sm:space-x-1.5 min-h-[36px] sm:min-h-[40px] ${
              activeTab === 'sync'
                ? 'bg-emerald-800 text-white shadow-xs'
                : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-200'
            }`}
          >
            <Cloud className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span>云端同步配置</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('storage')}
            className={`px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-xl text-[11px] sm:text-xs font-bold transition whitespace-nowrap flex items-center space-x-1 sm:space-x-1.5 min-h-[36px] sm:min-h-[40px] ${
              activeTab === 'storage'
                ? 'bg-emerald-800 text-white shadow-xs'
                : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-200'
            }`}
          >
            <HardDrive className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span>本地存储与快照 ({snapshots.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('logs')}
            className={`px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-xl text-[11px] sm:text-xs font-bold transition whitespace-nowrap flex items-center space-x-1 sm:space-x-1.5 min-h-[36px] sm:min-h-[40px] ${
              activeTab === 'logs'
                ? 'bg-emerald-800 text-white shadow-xs'
                : 'bg-white text-slate-600 hover:text-slate-900 border border-slate-200'
            }`}
          >
            <Activity className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span>同步记录 ({syncLogs.length})</span>
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-5 bg-white">
          <ImportProgressBanner status={syncProgressStatus} />

          {/* Status Feedback Banner */}
          {feedback && (
            <div
              className={`rounded-2xl p-3.5 border text-xs flex items-start space-x-2.5 ${
                feedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : feedback.type === 'error'
                    ? 'bg-red-50 border-red-200 text-red-800'
                    : 'bg-slate-50 border-slate-200 text-slate-800'
              }`}
            >
              {feedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              )}
              <div className="min-w-0 space-y-0.5">
                <p className="font-bold">{feedback.title}</p>
                {feedback.detail && <p className="text-[11px] opacity-90 leading-relaxed break-words">{feedback.detail}</p>}
              </div>
            </div>
          )}

          {/* TAB 1: CLOUD SYNC */}
          {activeTab === 'sync' && (
            <div className="space-y-5">
              {/* Sync Action Summary Strip */}
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs text-slate-600 space-y-0.5">
                    <div className="font-bold text-slate-900 text-sm">多设备双向同步控制台</div>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 tabular-nums">
                      <span>上次同步：{formatTimestamp(draftConfig.lastSyncAt)}</span>
                      <span aria-hidden="true">·</span>
                      <span>通道：{draftConfig.provider === 'webdav' ? 'WebDAV' : 'S3 / MinIO'}</span>
                      <span aria-hidden="true">·</span>
                      <span>{draftConfig.e2eeEnabled ? 'AES-256-GCM 已加密' : '标准 JSON'}</span>
                    </div>
                  </div>
                  <div className="text-[11px] font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg">
                    {isTauriApp
                      ? 'Tauri 原生存储与 HTTP 通道'
                      : hasNativeWebDav
                        ? '安卓原生 WebDAV/OkHttp 零跨域通道'
                        : isNativeApk
                          ? '安卓 APK 原生零跨域通道'
                          : 'Web 标准安全请求模式'}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                  <button
                    type="button"
                    disabled={isSyncing || isTesting}
                    onClick={() => handleRunSync('bidirectional')}
                    className="bg-emerald-800 hover:bg-emerald-700 disabled:opacity-60 text-white py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center space-x-1.5 min-h-[44px] transition shadow-xs"
                  >
                    <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
                    <span>{isSyncing ? '正在同步...' : '立即双向同步'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={isSyncing || isTesting}
                    onClick={handleTestConnection}
                    className="bg-white hover:bg-slate-100 disabled:opacity-60 text-slate-800 border border-slate-300 py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center space-x-1.5 min-h-[44px] transition"
                  >
                    <Server className="w-4 h-4 text-emerald-700" />
                    <span>{isTesting ? '检测中...' : '测试连接'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={isSyncing || isTesting}
                    onClick={() => handleRunSync('push')}
                    className="bg-white hover:bg-amber-50 disabled:opacity-60 text-amber-900 border border-amber-300 py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center space-x-1.5 min-h-[44px] transition"
                  >
                    <UploadCloud className="w-4 h-4 text-amber-700" />
                    <span>仅上传覆盖云端</span>
                  </button>
                  <button
                    type="button"
                    disabled={isSyncing || isTesting}
                    onClick={() => handleRunSync('pull')}
                    className="bg-white hover:bg-sky-50 disabled:opacity-60 text-sky-900 border border-sky-300 py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center space-x-1.5 min-h-[44px] transition"
                  >
                    <DownloadCloud className="w-4 h-4 text-sky-700" />
                    <span>仅拉取覆盖本机</span>
                  </button>
                </div>

                {/* Custom / Imported Formulas Sync Checkboxes */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                  <label className="flex items-start space-x-2 bg-white border border-slate-200 hover:border-emerald-400 rounded-xl px-3 py-2 cursor-pointer transition">
                    <input
                      type="checkbox"
                      checked={syncExportFormulasEnabled}
                      onChange={(e) => {
                        const next = { ...draftConfig, syncExportCustomFormulas: e.target.checked };
                        void persistDraft(next);
                      }}
                      className="w-4 h-4 mt-0.5 accent-emerald-700 rounded shrink-0"
                    />
                    <span className="text-xs text-slate-700 leading-snug">
                      <strong className="text-slate-900">
                        云端备份/上传时，方剂导入与自拟方导入的 TXT / JSON 或图片也一起备份
                      </strong>
                      <span className="block text-[11px] text-slate-500 mt-0.5">
                        含「导入方剂/自拟方」与「图片存方」（当前 {customFormulas.length} 首 / {customFormulaImagesCount} 图）
                      </span>
                    </span>
                  </label>
                  <label className="flex items-start space-x-2 bg-white border border-slate-200 hover:border-emerald-400 rounded-xl px-3 py-2 cursor-pointer transition">
                    <input
                      type="checkbox"
                      checked={syncImportFormulasEnabled}
                      onChange={(e) => {
                        const next = { ...draftConfig, syncImportCustomFormulas: e.target.checked };
                        void persistDraft(next);
                      }}
                      className="w-4 h-4 mt-0.5 accent-emerald-700 rounded shrink-0"
                    />
                    <span className="text-xs text-slate-700 leading-snug">
                      <strong className="text-slate-900">
                        云端同步/拉取导入时，方剂导入与自拟方导入的 TXT / JSON 或图片也一起导入
                      </strong>
                      <span className="block text-[11px] text-slate-500 mt-0.5">
                        取消勾选则仅同步患者与医案，完整保留本机现有自拟/导入方剂
                      </span>
                    </span>
                  </label>
                </div>
              </div>

              {/* Protocol Switcher */}
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <span className="text-sm font-bold text-slate-800">选择云端存储协议</span>
                  <div className="grid grid-cols-1 xs:grid-cols-2 sm:inline-flex bg-slate-100 p-1 rounded-xl border border-slate-200 gap-1 w-full sm:w-auto">
                    <button
                      type="button"
                      onClick={() => setProvider('webdav')}
                      className={`px-3 py-2 sm:py-1.5 rounded-lg text-xs font-bold transition text-center whitespace-normal sm:whitespace-nowrap ${
                        draftConfig.provider === 'webdav'
                          ? 'bg-white text-emerald-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      WebDAV（坚果云 / Alist / NAS）
                    </button>
                    <button
                      type="button"
                      onClick={() => setProvider('s3')}
                      className={`px-3 py-2 sm:py-1.5 rounded-lg text-xs font-bold transition text-center whitespace-normal sm:whitespace-nowrap ${
                        draftConfig.provider === 's3'
                          ? 'bg-white text-emerald-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      S3 / MinIO / R2 / OSS 对象存储
                    </button>
                  </div>
                </div>

                {/* WebDAV Form */}
                {draftConfig.provider === 'webdav' && (
                  <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                      <span>常用服务快速填充：</span>
                      <button
                        type="button"
                        onClick={() =>
                          setDraftConfig((prev) => ({
                            ...prev,
                            webdav: { ...prev.webdav, url: 'https://dav.jianguoyun.com/dav/' },
                          }))
                        }
                        className="px-2 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 hover:border-emerald-500 font-medium"
                      >
                        坚果云 WebDAV
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setDraftConfig((prev) => ({
                            ...prev,
                            webdav: { ...prev.webdav, url: 'https://infini-cloud.net/webdav/' },
                          }))
                        }
                        className="px-2 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 hover:border-emerald-500 font-medium"
                      >
                        InfiniCLOUD
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setDraftConfig((prev) => ({
                            ...prev,
                            webdav: { ...prev.webdav, url: 'http://192.168.1.100:5244/dav/' },
                          }))
                        }
                        className="px-2 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 hover:border-emerald-500 font-medium"
                      >
                        局域网 Alist / NAS
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div className="sm:col-span-2">
                        <label className="block font-semibold text-slate-700 mb-1">WebDAV 服务器地址</label>
                        <input
                          type="url"
                          value={draftConfig.webdav.url}
                          onChange={(e) =>
                            setDraftConfig((prev) => ({
                              ...prev,
                              webdav: { ...prev.webdav, url: e.target.value },
                            }))
                          }
                          placeholder="https://dav.jianguoyun.com/dav/"
                          className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">账号 / 用户名</label>
                        <input
                          type="text"
                          value={draftConfig.webdav.username}
                          onChange={(e) =>
                            setDraftConfig((prev) => ({
                              ...prev,
                              webdav: { ...prev.webdav, username: e.target.value },
                            }))
                          }
                          placeholder="例如：doctor@qq.com"
                          className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">应用专用密码 / Token</label>
                        <div className="relative">
                          <input
                            type={showPassword ? 'text' : 'password'}
                            value={draftConfig.webdav.password}
                            onChange={(e) =>
                              setDraftConfig((prev) => ({
                                ...prev,
                                webdav: { ...prev.webdav, password: e.target.value },
                              }))
                            }
                            placeholder="坚果云请在网页端生成应用密码"
                            className="w-full bg-white border border-slate-300 rounded-xl pl-3 pr-9 py-2.5 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword((v) => !v)}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                            aria-label="切换显示密码"
                          >
                            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">云端同步目录名</label>
                        <input
                          type="text"
                          value={draftConfig.webdav.remotePath}
                          onChange={(e) =>
                            setDraftConfig((prev) => ({
                              ...prev,
                              webdav: { ...prev.webdav, remotePath: e.target.value },
                            }))
                          }
                          placeholder="/muyuan-ehr"
                          className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Web 浏览器 CORS 代理（可选，安卓 APK 无需填写）
                        </label>
                        <input
                          type="url"
                          value={draftConfig.webdav.corsProxyUrl || ''}
                          onChange={(e) =>
                            setDraftConfig((prev) => ({
                              ...prev,
                              webdav: { ...prev.webdav, corsProxyUrl: e.target.value },
                            }))
                          }
                          placeholder="如 https://proxy.example.workers.dev/?url="
                          className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                        />
                      </div>
                    </div>

                    <div className="bg-emerald-50/80 border border-emerald-200/80 rounded-xl px-3 py-2.5 text-[11px] text-emerald-900 leading-relaxed space-y-1">
                      <div className="font-bold">坚果云填写提醒：</div>
                      <div>1. 服务器地址固定填 <code className="bg-white/80 px-1 rounded">https://dav.jianguoyun.com/dav/</code>；</div>
                      <div>2. 密码请登录坚果云网页版 → 账户信息 → 安全选项 → 第三方应用管理，添加“沐源医话”生成 16 位<strong>应用专用密码</strong>（切勿填网站登录密码）；</div>
                      <div>3. 默认目录名 <code className="bg-white/80 px-1 rounded">/muyuan-ehr</code> 将自动创建；也可设为 <code className="bg-white/80 px-1 rounded">/</code> 直接同步到根目录。</div>
                    </div>
                  </div>
                )}

                {/* S3 / MinIO Form */}
                {draftConfig.provider === 's3' && (
                  <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3 text-xs">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="sm:col-span-2">
                        <label className="block font-semibold text-slate-700 mb-1">
                          S3 Endpoint 地址（支持 MinIO / Cloudflare R2 / 阿里云 OSS / 腾讯云 COS / AWS S3）
                        </label>
                        <input
                          type="url"
                          value={draftConfig.s3.endpoint}
                          onChange={(e) =>
                            setDraftConfig((prev) => ({
                              ...prev,
                              s3: { ...prev.s3, endpoint: e.target.value },
                            }))
                          }
                          placeholder="例如 https://xxx.r2.cloudflarestorage.com 或 http://192.168.1.10:9000"
                          className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Bucket 存储桶名称</label>
                        <input
                          type="text"
                          value={draftConfig.s3.bucket}
                          onChange={(e) =>
                            setDraftConfig((prev) => ({
                              ...prev,
                              s3: { ...prev.s3, bucket: e.target.value },
                            }))
                          }
                          placeholder="muyuan-clinic"
                          className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Region 区域（R2 填 auto）</label>
                        <input
                          type="text"
                          value={draftConfig.s3.region}
                          onChange={(e) =>
                            setDraftConfig((prev) => ({
                              ...prev,
                              s3: { ...prev.s3, region: e.target.value },
                            }))
                          }
                          placeholder="auto / us-east-1"
                          className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Access Key ID</label>
                        <input
                          type="text"
                          value={draftConfig.s3.accessKeyId}
                          onChange={(e) =>
                            setDraftConfig((prev) => ({
                              ...prev,
                              s3: { ...prev.s3, accessKeyId: e.target.value },
                            }))
                          }
                          placeholder="输入 AccessKey"
                          className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Secret Access Key</label>
                        <div className="relative">
                          <input
                            type={showS3Secret ? 'text' : 'password'}
                            value={draftConfig.s3.secretAccessKey}
                            onChange={(e) =>
                              setDraftConfig((prev) => ({
                                ...prev,
                                s3: { ...prev.s3, secretAccessKey: e.target.value },
                              }))
                            }
                            placeholder="输入 SecretKey"
                            className="w-full bg-white border border-slate-300 rounded-xl pl-3 pr-9 py-2.5 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                          />
                          <button
                            type="button"
                            onClick={() => setShowS3Secret((v) => !v)}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                            aria-label="切换显示 SecretKey"
                          >
                            {showS3Secret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">对象路径前缀</label>
                        <input
                          type="text"
                          value={draftConfig.s3.prefix}
                          onChange={(e) =>
                            setDraftConfig((prev) => ({
                              ...prev,
                              s3: { ...prev.s3, prefix: e.target.value },
                            }))
                          }
                          placeholder="muyuan-ehr"
                          className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                        />
                      </div>
                      <div className="flex items-center pt-5">
                        <label className="flex items-center space-x-2 cursor-pointer font-semibold text-slate-700">
                          <input
                            type="checkbox"
                            checked={draftConfig.s3.forcePathStyle}
                            onChange={(e) =>
                              setDraftConfig((prev) => ({
                                ...prev,
                                s3: { ...prev.s3, forcePathStyle: e.target.checked },
                              }))
                            }
                            className="w-4 h-4 accent-emerald-700 rounded"
                          />
                          <span>使用 Path-Style 路径（MinIO / R2 建议开启）</span>
                        </label>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Moodiary E2EE + Auto Sync Policy */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="border border-slate-200 rounded-2xl p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-2 font-bold text-slate-800 text-xs">
                      <Lock className="w-4 h-4 text-emerald-700" />
                      <span>端到端信封加密（E2EE · AES-256-GCM）</span>
                    </div>
                    <input
                      type="checkbox"
                      checked={draftConfig.e2eeEnabled}
                      onChange={(e) =>
                        setDraftConfig((prev) => ({ ...prev, e2eeEnabled: e.target.checked }))
                      }
                      className="w-4 h-4 accent-emerald-700 rounded"
                    />
                  </div>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    开启后，所有患者病历与舌苔图片在离开本机前先加密为密文，第三方网盘无法窥探患者隐私。请妥善牢记密钥，遗忘无法找回。
                  </p>
                  {draftConfig.e2eeEnabled && (
                    <div className="relative pt-1">
                      <KeyRound className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-[17px]" />
                      <input
                        type={showE2EEKey ? 'text' : 'password'}
                        value={draftConfig.e2eePassphrase}
                        onChange={(e) =>
                          setDraftConfig((prev) => ({ ...prev, e2eePassphrase: e.target.value }))
                        }
                        placeholder="设置不少于 4 位的端到端加密密码"
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl pl-8 pr-9 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      />
                      <button
                        type="button"
                        onClick={() => setShowE2EEKey((v) => !v)}
                        className="absolute right-2.5 top-[15px] text-slate-400 hover:text-slate-700"
                      >
                        {showE2EEKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  )}
                </div>

                <div className="border border-slate-200 rounded-2xl p-4 space-y-2.5">
                  <div className="flex items-center space-x-2 font-bold text-slate-800 text-xs">
                    <ShieldCheck className="w-4 h-4 text-emerald-700" />
                    <span>自动同步与多端防冲突策略</span>
                  </div>
                  <label className="flex items-center space-x-2 text-xs text-slate-700 cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={draftConfig.autoSyncOnLaunch}
                      onChange={(e) =>
                        setDraftConfig((prev) => ({ ...prev, autoSyncOnLaunch: e.target.checked }))
                      }
                      className="w-4 h-4 accent-emerald-700 rounded"
                    />
                    <span>打开应用时自动拉取并合并云端新医案</span>
                  </label>
                  <label className="flex items-center space-x-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draftConfig.autoSyncOnSave}
                      onChange={(e) =>
                        setDraftConfig((prev) => ({ ...prev, autoSyncOnSave: e.target.checked }))
                      }
                      className="w-4 h-4 accent-emerald-700 rounded"
                    />
                    <span>保存患者或看诊记录后自动异步推送云端</span>
                  </label>
                  <p className="text-[11px] text-slate-500">
                    基于时间戳 LWW 与删除墓碑自动合并多端改动，并在覆盖前自动保留本地快照。
                  </p>
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleSaveConfigOnly}
                  className="bg-slate-800 hover:bg-slate-700 text-white px-5 py-2.5 rounded-xl text-xs font-bold min-h-[44px] transition"
                >
                  仅保存当前同步设置
                </button>
              </div>
            </div>
          )}

          {/* TAB 2: LOCAL STORAGE & SNAPSHOTS */}
          {activeTab === 'storage' && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="border border-slate-200 rounded-2xl p-3.5 bg-slate-50">
                  <div className="text-[11px] text-slate-500">本地存储引擎</div>
                  <div className="text-xs sm:text-sm font-bold text-emerald-900 mt-1 leading-snug">
                    {storageStats?.engineLabel ||
                      (storageStats?.engine === 'tauri-sqlite-desktop'
                        ? 'Tauri 原生 SQLite + assets/ (PC)'
                        : storageStats?.engine === 'tauri-sqlite-android'
                          ? 'Tauri Mobile SQLite + 安卓私有目录'
                          : storageStats?.engine === 'sqlite-opfs'
                            ? 'SQLite-Wasm + OPFS'
                            : storageStats?.engine === 'sqlite-capacitor'
                              ? 'SQLite + 安卓私有目录'
                              : storageStats?.engine === 'indexeddb'
                                ? 'IndexedDB 大容量库'
                                : 'LocalStorage 兼容')}
                  </div>
                </div>
                <div className="border border-slate-200 rounded-2xl p-3.5 bg-slate-50">
                  <div className="text-[11px] text-slate-500">当前医案体量（含独立图片）</div>
                  <div className="text-sm font-bold text-slate-900 mt-1 tabular-nums">
                    {formatBytes(storageStats?.payloadBytes)}
                  </div>
                  {typeof storageStats?.assetFileCount === 'number' && (
                    <div className="text-[11px] text-emerald-700 mt-0.5 tabular-nums">
                      assets/ {storageStats.assetFileCount} 个文件
                      {storageStats.dedupSavedCount && storageStats.dedupSavedCount > 0
                        ? `（去重省 ${storageStats.dedupSavedCount} 张）`
                        : ''}
                    </div>
                  )}
                </div>
                <div className="border border-slate-200 rounded-2xl p-3.5 bg-slate-50">
                  <div className="text-[11px] text-slate-500">患者 / 医案 / 方剂 / 图片</div>
                  <div className="text-sm font-bold text-slate-900 mt-1 tabular-nums">
                    {patients.length} / {visits.length} / {customFormulas.length} / {storageStats?.imageCount || 0}
                  </div>
                </div>
                <div className="border border-slate-200 rounded-2xl p-3.5 bg-slate-50">
                  <div className="text-[11px] text-slate-500">设备可用存储空间</div>
                  <div className="text-sm font-bold text-slate-900 mt-1 tabular-nums">
                    {storageStats?.quotaTotalBytes
                      ? formatBytes(storageStats.quotaTotalBytes)
                      : '大容量沙盒'}
                  </div>
                </div>
              </div>

              {storageStats?.legacyIndexedDbExists &&
                (storageStats.engine.startsWith('sqlite') ||
                  storageStats.engine.startsWith('tauri-sqlite')) && (
                  <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-0.5 min-w-0 flex-1">
                      <h4 className="font-bold text-amber-900 text-xs sm:text-sm">
                        检测到旧版 IndexedDB 迁移保留备份（双保险保留中）
                      </h4>
                      <p className="text-[11px] text-amber-800 leading-relaxed">
                        系统已将全部医案与图片无损迁移至 SQLite + 独立 SHA-256 资产目录，为防意外未自动删除旧库。您核对全部患者与图片无误后，可手动释放旧空间。
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPendingClearLegacyIdb(true)}
                      className="bg-amber-700 hover:bg-amber-600 text-white px-3.5 py-2 rounded-xl text-xs font-bold transition whitespace-nowrap shrink-0"
                    >
                      确认迁移无误后清除旧 IndexedDB
                    </button>
                  </div>
                )}

              <div className="border border-slate-200 rounded-2xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="font-bold text-slate-900 text-sm flex items-center space-x-1.5">
                      <History className="w-4 h-4 text-emerald-700" />
                      <span>本机时光机快照（自动 + 手动备份点）</span>
                    </h4>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      每次云端合并覆盖前自动留存一份本机完整快照，误操作时可一键无损回滚（最多保留 15 份）。
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleCreateManualSnapshot}
                    className="bg-emerald-800 hover:bg-emerald-700 text-white px-3.5 py-2 rounded-xl text-xs font-bold flex items-center space-x-1.5 min-h-[40px] transition"
                  >
                    <Plus className="w-4 h-4" />
                    <span>立即创建本机快照</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <label className="flex items-start space-x-2 bg-slate-50 border border-slate-200 hover:border-emerald-400 rounded-xl px-3 py-2 cursor-pointer transition">
                    <input
                      type="checkbox"
                      checked={includeFormulasInSnapshotBackup}
                      onChange={(e) => setIncludeFormulasInSnapshotBackup(e.target.checked)}
                      className="w-4 h-4 mt-0.5 accent-emerald-700 rounded shrink-0"
                    />
                    <span className="text-xs text-slate-700 leading-snug">
                      <strong className="text-slate-900">
                        本地快照备份时，方剂导入与自拟方导入的 TXT / JSON 或图片也一起备份
                      </strong>
                      <span className="block text-[11px] text-slate-500 mt-0.5">
                        包含「导入方剂/自拟方」与「图片存方」（当前 {customFormulas.length} 首 / {customFormulaImagesCount} 图）
                      </span>
                    </span>
                  </label>
                  <label className="flex items-start space-x-2 bg-slate-50 border border-slate-200 hover:border-emerald-400 rounded-xl px-3 py-2 cursor-pointer transition">
                    <input
                      type="checkbox"
                      checked={includeFormulasInSnapshotRestore}
                      onChange={(e) => setIncludeFormulasInSnapshotRestore(e.target.checked)}
                      className="w-4 h-4 mt-0.5 accent-emerald-700 rounded shrink-0"
                    />
                    <span className="text-xs text-slate-700 leading-snug">
                      <strong className="text-slate-900">
                        本地快照同步/回滚导入时，方剂导入与自拟方导入的 TXT / JSON 或图片也一起导入
                      </strong>
                      <span className="block text-[11px] text-slate-500 mt-0.5">
                        取消勾选则仅恢复患者与医案，保留当前本机已保存的方剂
                      </span>
                    </span>
                  </label>
                </div>

                {snapshots.length === 0 ? (
                  <div className="text-center py-8 bg-slate-50 rounded-xl text-xs text-slate-500">
                    暂无本地快照，点击右上角即可生成第一份本机安全存档。
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                    {snapshots.map((snap) => (
                      <div
                        key={snap.id}
                        className="p-3 bg-white hover:bg-slate-50 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="text-xs font-bold text-slate-800">{snap.reason}</div>
                          <div className="text-[11px] text-slate-500 tabular-nums">
                            {formatTimestamp(snap.createdAt)} · {snap.patientCount} 位患者 · {snap.visitCount} 诊 · {snap.formulaCount || 0} 方 · {snap.imageCount} 图 · {formatBytes(snap.sizeBytes)}
                          </div>
                        </div>
                        <div className="flex items-center space-x-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleRestoreSnapshot(snap)}
                            className="bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center space-x-1"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>回滚恢复</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingDeleteSnapshot(snap)}
                            className="text-slate-400 hover:text-red-600 p-1.5 rounded-lg transition"
                            aria-label="删除此快照"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: SYNC LOGS */}
          {activeTab === 'logs' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-slate-800">最近云端同步明细记录</h4>
                {syncLogs.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setPendingClearLogs(true)}
                    className="text-xs text-slate-500 hover:text-red-600 font-medium"
                  >
                    清空日志
                  </button>
                )}
              </div>

              {syncLogs.length === 0 ? (
                <div className="text-center py-10 bg-slate-50 rounded-2xl border border-slate-200 text-xs text-slate-500">
                  暂无云端同步记录。
                </div>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden">
                  {syncLogs.map((log) => (
                    <div key={log.id} className="p-3.5 bg-white text-xs space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center space-x-2 font-bold">
                          {log.status === 'success' ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          ) : (
                            <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                          )}
                          <span className={log.status === 'success' ? 'text-emerald-900' : 'text-red-700'}>
                            {log.message}
                          </span>
                        </div>
                        <span className="text-[11px] text-slate-400 tabular-nums">
                          {formatTimestamp(log.timestamp)}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 pl-6">
                        协议：{log.provider.toUpperCase()} · 动作：{log.action}
                        {log.details ? ` · ${log.details}` : ''}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Delete Snapshot Confirmation Modal */}
      <ConfirmModal
        isOpen={Boolean(pendingDeleteSnapshot)}
        title="确认删除本机快照"
        message={
          pendingDeleteSnapshot ? (
            <>
              确认删除本机快照「<strong className="text-slate-900">{pendingDeleteSnapshot.reason}</strong>」（
              {formatTimestamp(pendingDeleteSnapshot.createdAt)}）？删除后将无法通过此快照回滚历史数据。
            </>
          ) : (
            ''
          )
        }
        confirmText="确认删除"
        onCancel={() => setPendingDeleteSnapshot(null)}
        onConfirm={async () => {
          if (pendingDeleteSnapshot) {
            await handleDeleteSnapshot(pendingDeleteSnapshot.id);
          }
          setPendingDeleteSnapshot(null);
        }}
      />

      {/* Clear Sync Logs Confirmation Modal */}
      <ConfirmModal
        isOpen={pendingClearLogs}
        title="确认清空同步日志"
        message="确认清空全部云端同步明细记录吗？清空后将无法查看历史同步记录。"
        confirmText="确认清空"
        onCancel={() => setPendingClearLogs(false)}
        onConfirm={async () => {
          await handleClearLogs();
          setPendingClearLogs(false);
        }}
      />

      {/* Push / Pull Overwrite Sync Confirmation Modal */}
      <ConfirmModal
        isOpen={Boolean(pendingSyncConfirmMode)}
        title={pendingSyncConfirmMode === 'push' ? '确认上传覆盖云端' : '确认从云端拉取覆盖本机'}
        message={
          pendingSyncConfirmMode === 'push'
            ? syncExportFormulasEnabled
              ? '确认将本机全部患者、医案与自拟/导入方剂（含图片）上传覆盖云端备份吗？'
              : '确认将本机全部患者与医案上传覆盖云端备份吗？（未勾选备份自拟/导入方剂）'
            : syncImportFormulasEnabled
              ? '确认从云端拉取档案（含自拟/导入方剂）并覆盖本机当前数据吗？（操作前将自动生成本机恢复快照）'
              : '确认从云端拉取患者与医案并覆盖本机吗？（未勾选导入方剂，将保留本机现有方剂；操作前将自动生成恢复快照）'
        }
        confirmText={pendingSyncConfirmMode === 'push' ? '确认上传覆盖' : '确认拉取覆盖'}
        onCancel={() => setPendingSyncConfirmMode(null)}
        onConfirm={async () => {
          const targetMode = pendingSyncConfirmMode;
          setPendingSyncConfirmMode(null);
          if (targetMode) {
            await executeRunSync(targetMode);
          }
        }}
      />

      {/* Restore Snapshot Confirmation Modal */}
      <ConfirmModal
        isOpen={Boolean(pendingRestoreSnapshot)}
        title="确认回滚恢复快照"
        message={
          pendingRestoreSnapshot ? (
            <>
              确认将本机数据回滚至 <strong className="text-slate-900">{formatTimestamp(pendingRestoreSnapshot.createdAt)}</strong>{' '}
              的快照吗？（包含 <strong>{pendingRestoreSnapshot.patientCount}</strong> 位患者、
              <strong>{pendingRestoreSnapshot.visitCount}</strong> 条医案、
              <strong>{includeFormulasInSnapshotRestore ? pendingRestoreSnapshot.formulaCount || 0 : 0}</strong> 首自拟/导入方剂
              {!includeFormulasInSnapshotRestore ? '；未勾选导入方剂，将保留本机现有方剂' : ''}）
            </>
          ) : (
            ''
          )
        }
        confirmText="确认回滚恢复"
        variant="primary"
        onCancel={() => setPendingRestoreSnapshot(null)}
        onConfirm={async () => {
          const snap = pendingRestoreSnapshot;
          setPendingRestoreSnapshot(null);
          if (snap) {
            await executeRestoreSnapshot(snap);
          }
        }}
      />

      {/* Confirm Manual Deletion of Legacy IndexedDB after SQLite Migration */}
      <ConfirmModal
        isOpen={pendingClearLegacyIdb}
        title="确认清理旧版 IndexedDB 存储"
        message="请确认新版 SQLite 存储中的患者档案、医案与图片均显示正常。清理后将永久移除旧版 IndexedDB 冗余库并释放设备空间（SQLite 数据不受任何影响）。"
        confirmText="确认清除旧 IndexedDB"
        variant="danger"
        onCancel={() => setPendingClearLegacyIdb(false)}
        onConfirm={async () => {
          setPendingClearLegacyIdb(false);
          await handleConfirmClearLegacyIdb();
        }}
      />
    </div>
  );
};
