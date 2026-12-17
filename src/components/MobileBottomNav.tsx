import React from 'react';
import { Search, Stethoscope, UserPlus, BookOpen, Download } from 'lucide-react';

interface MobileBottomNavProps {
  currentView: 'search' | 'consultation';
  onNavigateHome: () => void;
  onNavigateConsultation: () => void;
  onOpenNewPatient: () => void;
  onOpenFormulas: () => void;
  onOpenBackup: () => void;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  currentView,
  onNavigateHome,
  onNavigateConsultation,
  onOpenNewPatient,
  onOpenFormulas,
  onOpenBackup
}) => {
  return (
    <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200/90 shadow-[0_-4px_20px_rgba(0,0,0,0.06)] px-1.5 pt-1.5 pb-[max(0.65rem,env(safe-area-inset-bottom))] overflow-visible">
      <div className="grid grid-cols-5 items-end max-w-md mx-auto">
        {/* 1. 检索/首页 */}
        <button
          onClick={onNavigateHome}
          className={`flex flex-col items-center justify-end py-1 px-0.5 rounded-xl transition ${
            currentView === 'search'
              ? 'text-emerald-800 font-bold'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <Search className="w-5 h-5 mb-1 shrink-0" />
          <span className="text-[10px] leading-none whitespace-nowrap">检索档案</span>
        </button>

        {/* 2. 新建患者 */}
        <button
          onClick={onOpenNewPatient}
          className="flex flex-col items-center justify-end py-1 px-0.5 rounded-xl text-slate-500 hover:text-slate-800 transition"
        >
          <UserPlus className="w-5 h-5 mb-1 text-teal-700 shrink-0" />
          <span className="text-[10px] leading-none whitespace-nowrap">新建患者</span>
        </button>

        {/* 3. 看诊开方 (中心高亮核心按钮，圆形上移且文字与其余四项齐平完整显示) */}
        <button
          onClick={onNavigateConsultation}
          className="flex flex-col items-center justify-end py-1 px-0.5 relative group"
        >
          <div className={`-mt-7 mb-1 w-12 h-12 rounded-full flex items-center justify-center shadow-lg border-[3px] border-white transition-transform active:scale-95 shrink-0 ${
            currentView === 'consultation'
              ? 'bg-amber-600 ring-2 ring-amber-300 text-white'
              : 'bg-emerald-800 hover:bg-emerald-700 text-white'
          }`}>
            <Stethoscope className="w-6 h-6 text-amber-200" />
          </div>
          <span className="text-[10px] leading-none font-bold text-emerald-900 whitespace-nowrap">开方看诊</span>
        </button>

        {/* 4. 经典方剂 */}
        <button
          onClick={onOpenFormulas}
          className="flex flex-col items-center justify-end py-1 px-0.5 rounded-xl text-slate-500 hover:text-slate-800 transition"
        >
          <BookOpen className="w-5 h-5 mb-1 text-amber-700 shrink-0" />
          <span className="text-[10px] leading-none whitespace-nowrap">经典方剂</span>
        </button>

        {/* 5. 数据备份与多格式导出 */}
        <button
          onClick={onOpenBackup}
          className="flex flex-col items-center justify-end py-1 px-0.5 rounded-xl text-slate-500 hover:text-slate-800 transition"
        >
          <Download className="w-5 h-5 mb-1 text-emerald-700 shrink-0" />
          <span className="text-[10px] leading-none whitespace-nowrap">多端备份</span>
        </button>
      </div>
    </nav>
  );
};
