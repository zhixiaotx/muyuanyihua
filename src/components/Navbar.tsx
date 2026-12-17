import React from 'react';
import { Stethoscope, Download, HelpCircle, HardDrive, ShieldCheck } from 'lucide-react';

interface NavbarProps {
  onOpenDeploymentGuide: () => void;
  onOpenBackup: () => void;
  onOpenFormulas: () => void;
  patientCount: number;
  visitCount: number;
}

export const Navbar: React.FC<NavbarProps> = ({
  onOpenDeploymentGuide,
  onOpenBackup,
  onOpenFormulas,
  patientCount,
  visitCount
}) => {
  return (
    <header className="bg-emerald-900 text-white shadow-md sticky top-0 z-30">
      <div className="max-w-7xl mx-auto px-3 sm:px-4 py-2.5 sm:py-3 flex items-center justify-between gap-2">
        <div className="flex items-center space-x-2 sm:space-x-3 min-w-0">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-emerald-700 flex items-center justify-center shadow-inner border border-emerald-600 shrink-0">
            <Stethoscope className="w-5 h-5 sm:w-6 sm:h-6 text-amber-200" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center space-x-1.5 sm:space-x-2">
              <h1 className="text-base sm:text-xl font-bold tracking-wider text-amber-100 whitespace-nowrap">沐源医话</h1>
              <span className="text-[10px] sm:text-xs bg-emerald-800 text-amber-200 px-1.5 sm:px-2 py-0.5 rounded-full border border-emerald-700 shrink-0 whitespace-nowrap">
                <span className="hidden min-[380px]:inline">中医师版 </span>{import.meta.env.VITE_APP_VERSION || 'v1.0.0'}
              </span>
            </div>
            <p className="text-[11px] sm:text-xs text-emerald-300 truncate hidden sm:block">极速检索 · 结构化四诊 · 离线全平台</p>
          </div>
        </div>

        <div className="flex items-center space-x-1.5 sm:space-x-3 shrink-0">
          <div className="hidden md:flex items-center space-x-3 bg-emerald-800/80 px-3 py-1.5 rounded-lg text-xs text-emerald-200 border border-emerald-700">
            <span>档案: <strong className="text-white">{patientCount}</strong> 位</span>
            <span className="text-emerald-600">|</span>
            <span>医案: <strong className="text-white">{visitCount}</strong> 诊</span>
            <span className="text-emerald-600">|</span>
            <span className="flex items-center text-emerald-300"><ShieldCheck className="w-3.5 h-3.5 mr-1 text-amber-300" />离线安全存储</span>
          </div>

          <button
            onClick={onOpenFormulas}
            className="hidden md:flex items-center space-x-1.5 bg-emerald-800 hover:bg-emerald-700 text-emerald-100 px-3 py-2 rounded-lg text-xs font-medium transition border border-emerald-700 shadow-sm"
            title="经典方剂库参考"
          >
            <HardDrive className="w-4 h-4 text-amber-300" />
            <span>方剂库</span>
          </button>

          <button
            onClick={onOpenBackup}
            className="hidden md:flex items-center space-x-1.5 bg-emerald-800 hover:bg-emerald-700 text-emerald-100 px-3 py-2 rounded-lg text-xs font-medium transition border border-emerald-700 shadow-sm"
            title="数据备份与恢复"
          >
            <Download className="w-4 h-4 text-emerald-300" />
            <span>数据备份</span>
          </button>

          <button
            onClick={onOpenDeploymentGuide}
            className="flex items-center space-x-1 sm:space-x-1.5 bg-amber-600 hover:bg-amber-500 text-white px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-lg text-xs font-medium transition shadow-sm whitespace-nowrap"
            title="Win端 / 安卓端 / Web端软件使用说明书"
          >
            <HelpCircle className="w-4 h-4 shrink-0" />
            <span className="text-[11px] sm:text-xs">说明书</span>
          </button>
        </div>
      </div>
    </header>
  );
};
