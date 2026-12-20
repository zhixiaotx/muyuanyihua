import React from 'react';
import { Download, HelpCircle, HardDrive, ShieldCheck, Cloud, RefreshCw, Sparkles } from 'lucide-react';
import appLogo from '../assets/images/muyuan_app_logo_1797516256213.jpg';
import { SyncStatusState } from '../types';

interface NavbarProps {
  onOpenDeploymentGuide: () => void;
  onOpenBackup: () => void;
  onOpenCloudSync: () => void;
  onOpenFormulas: () => void;
  onOpenAiAssistant: () => void;
  patientCount: number;
  visitCount: number;
  syncStatus?: SyncStatusState;
}

export const Navbar: React.FC<NavbarProps> = ({
  onOpenDeploymentGuide,
  onOpenBackup,
  onOpenCloudSync,
  onOpenFormulas,
  onOpenAiAssistant,
  patientCount,
  visitCount,
  syncStatus,
}) => {
  const isSyncing = syncStatus?.state === 'syncing';

  return (
    <header className="bg-emerald-900 text-white shadow-md sticky top-0 z-30">
      <div className="max-w-7xl mx-auto px-3 sm:px-4 py-2.5 sm:py-3 flex items-center justify-between gap-2">
        <div className="flex items-center space-x-2 sm:space-x-3 min-w-0">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl overflow-hidden bg-emerald-800 shadow-inner border border-amber-300/40 shrink-0">
            <img
              src={appLogo}
              alt="沐源医话 Logo"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover block"
            />
          </div>
          <div className="min-w-0">
            <div className="flex items-center space-x-1.5 sm:space-x-2">
              <h1 className="text-base sm:text-xl font-bold tracking-wider text-amber-100 whitespace-nowrap">沐源医话</h1>
              <span className="text-[10px] sm:text-xs bg-emerald-800 text-amber-200 px-1.5 sm:px-2 py-0.5 rounded-full border border-emerald-700 shrink-0 whitespace-nowrap">
                <span className="hidden min-[380px]:inline">中医师版 </span>{import.meta.env.VITE_APP_VERSION || 'v2.0.0'}
              </span>
            </div>
            <p className="text-[11px] sm:text-xs text-emerald-300 truncate hidden sm:block">极速检索 · 结构化四诊 · SQLite + 哈希去重存储 · AI智能辨证</p>
          </div>
        </div>

        <div className="flex items-center space-x-1.5 sm:space-x-2.5 shrink-0">
          <div className="hidden lg:flex items-center space-x-3 bg-emerald-800/80 px-3 py-1.5 rounded-lg text-xs text-emerald-200 border border-emerald-700 tabular-nums">
            <span>档案: <strong className="text-white">{patientCount}</strong> 位</span>
            <span className="text-emerald-600">|</span>
            <span>医案: <strong className="text-white">{visitCount}</strong> 诊</span>
            <span className="text-emerald-600">|</span>
            <span className="flex items-center text-emerald-300"><ShieldCheck className="w-3.5 h-3.5 mr-1 text-amber-300" />本地加密存储</span>
          </div>

          <button
            onClick={onOpenAiAssistant}
            className="flex items-center space-x-1 sm:space-x-1.5 bg-gradient-to-r from-amber-600 to-amber-700 hover:from-amber-500 hover:to-amber-600 text-white px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-lg text-xs font-medium transition shadow-sm whitespace-nowrap border border-amber-500"
            title="AI 智能中医助手与医案辨证分析"
          >
            <Sparkles className="w-4 h-4 text-amber-200 animate-pulse shrink-0" />
            <span className="text-[11px] sm:text-xs font-semibold">AI助手</span>
          </button>

          <button
            onClick={onOpenFormulas}
            className="hidden md:flex items-center space-x-1.5 bg-emerald-800 hover:bg-emerald-700 text-emerald-100 px-3 py-2 rounded-lg text-xs font-medium transition border border-emerald-700 shadow-sm whitespace-nowrap"
            title="经典方剂库参考"
          >
            <HardDrive className="w-4 h-4 text-amber-300" />
            <span>方剂库</span>
          </button>

          <button
            onClick={onOpenBackup}
            className="hidden md:flex items-center space-x-1.5 bg-emerald-800 hover:bg-emerald-700 text-emerald-100 px-3 py-2 rounded-lg text-xs font-medium transition border border-emerald-700 shadow-sm whitespace-nowrap"
            title="多格式导出与数据恢复"
          >
            <Download className="w-4 h-4 text-emerald-300" />
            <span>导入导出</span>
          </button>

          <button
            onClick={onOpenCloudSync}
            className="flex items-center space-x-1 sm:space-x-1.5 bg-emerald-800 hover:bg-emerald-700 text-emerald-100 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-lg text-xs font-medium transition border border-emerald-600 shadow-sm whitespace-nowrap"
            title="WebDAV / S3 云端同步与本机快照"
          >
            {isSyncing ? (
              <RefreshCw className="w-4 h-4 text-amber-300 animate-spin shrink-0" />
            ) : (
              <Cloud className="w-4 h-4 text-amber-300 shrink-0" />
            )}
            <span className="text-[11px] sm:text-xs">{isSyncing ? '同步中' : '云同步'}</span>
          </button>

          <button
            onClick={onOpenDeploymentGuide}
            className="flex items-center space-x-1 sm:space-x-1.5 bg-emerald-800 hover:bg-emerald-700 text-emerald-100 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-lg text-xs font-medium transition border border-emerald-600 shadow-sm whitespace-nowrap"
            title="Win端 / 安卓端 / Web端软件使用说明书"
          >
            <HelpCircle className="w-4 h-4 text-emerald-300 shrink-0" />
            <span className="text-[11px] sm:text-xs">说明书</span>
          </button>
        </div>
      </div>
    </header>
  );
};
