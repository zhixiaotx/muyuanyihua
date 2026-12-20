import React, { useState } from 'react';
import { Patient, VisitRecord } from '../types';
import { Search, UserPlus, User, PlusCircle } from 'lucide-react';
import clinicBanner from '../assets/images/muyuan_clinic_banner_1797516255627.jpg';

interface PatientSearchProps {
  patients: Patient[];
  visits: VisitRecord[];
  onSelectPatient: (patient: Patient) => void;
  onStartNewConsultation: (prefillName?: string) => void;
  onViewPatientHistory: (patient: Patient) => void;
  onEditPatient: (patient: Patient) => void;
  onDeletePatient: (patientId: string) => void;
  onAddNewPatientModal: (defaultName?: string) => void;
}

export const PatientSearch: React.FC<PatientSearchProps> = ({
  patients,
  visits,
  onSelectPatient,
  onStartNewConsultation,
  onViewPatientHistory,
  onEditPatient,
  onDeletePatient,
  onAddNewPatientModal
}) => {
  const [searchTerm, setSearchTerm] = useState('');

  // Filter patients by name, phone, or pinyin
  const filteredPatients = patients.filter(p => {
    const term = searchTerm.trim().toLowerCase();
    if (!term) return true;
    return (
      (p.name || '').toLowerCase().includes(term) ||
      (p.phone || '').includes(term) ||
      (p.pinyin || '').toLowerCase().includes(term) ||
      (p.tags || []).some(t => t.toLowerCase().includes(term))
    );
  });

  // Get latest image for patient if available across their visits
  const getPatientImage = (patientId: string): string | null => {
    const sortedVisits = visits
      .filter(v => v.patientId === patientId && v.images && v.images.length > 0)
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    return sortedVisits[0]?.images?.[0] || null;
  };

  // Generate WeChat-style rounded-square contact avatar SVG data URL when no photo is uploaded
  const getWeChatAvatarUrl = (patient: Patient, index: number): string => {
    const palette = ['#07C160', '#2782D7', '#FA9D3B', '#10AEFF', '#6467F0', '#F17C67'];
    const bg = palette[index % palette.length];
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 88 88"><rect width="88" height="88" fill="${bg}"/><circle cx="44" cy="34" r="15" fill="rgba(255,255,255,0.92)"/><path d="M18 76c0-14.5 11.6-24 26-24s26 9.5 26 24v12H18V76z" fill="rgba(255,255,255,0.92)"/></svg>`;
    return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  };

  const exactMatch = patients.some(p => p.name === searchTerm.trim());

  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-4 pt-4 sm:pt-6 pb-28 md:pb-8">
      {/* Search Header Hero */}
      <div className="relative overflow-hidden bg-gradient-to-r from-emerald-900 to-teal-900 rounded-2xl p-6 md:p-8 text-white shadow-lg mb-8">
        <img
          src={clinicBanner}
          alt="沐源医话中医数字工作台"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-20 pointer-events-none select-none"
        />
        <div className="relative z-10 max-w-2xl mx-auto text-center space-y-3">
          <h2 className="text-2xl md:text-3xl font-bold tracking-tight text-amber-100">
            快捷患者检索与医案工作台
          </h2>
          <p className="text-sm text-emerald-200">
            输入患者姓名或拼音首字母，秒级定位历史病历；新患者一键建档，告别杂乱笔记！
          </p>

          {/* Big Search Input */}
          <div className="relative mt-6">
            <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
              <Search className="h-6 w-6 text-emerald-400" />
            </div>
            <input
              id="patient-search-input"
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="请输入患者姓名（如：林清远、周明轩）、手机号或拼音首字母..."
              className="w-full pl-12 pr-32 py-4 bg-white text-slate-900 rounded-xl shadow-xl text-base md:text-lg focus:outline-none focus:ring-4 focus:ring-amber-400 font-medium placeholder:text-slate-400 scroll-mt-24"
              autoFocus
            />
            <div className="absolute inset-y-1.5 right-1.5 flex items-center space-x-1">
              {searchTerm && (
                <button
                  onClick={() => setSearchTerm('')}
                  className="px-2.5 sm:px-3 py-2 text-xs text-slate-500 hover:text-slate-700 bg-slate-100 rounded-lg transition"
                >
                  清空
                </button>
              )}
              <button
                onClick={() => onAddNewPatientModal(searchTerm.trim())}
                className="bg-emerald-700 hover:bg-emerald-600 text-white px-2.5 sm:px-4 py-2 sm:py-2.5 rounded-lg text-xs sm:text-sm font-semibold flex items-center space-x-1 transition shadow shrink-0"
              >
                <UserPlus className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                <span className="hidden sm:inline">新建患者</span>
                <span className="sm:hidden">新建</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Quick Not Found or New Patient prompt if search term is active and not exact match */}
      {searchTerm.trim() && !exactMatch && filteredPatients.length === 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-6 text-center mb-8 shadow-sm">
          <div className="w-12 h-12 bg-amber-100 text-amber-800 rounded-full flex items-center justify-center mx-auto mb-3">
            <UserPlus className="w-6 h-6" />
          </div>
          <h3 className="text-lg font-bold text-amber-900">未找到患者「{searchTerm.trim()}」</h3>
          <p className="text-sm text-amber-700 mt-1 mb-4">系统中暂无此患者档案，您可以直接为他/她建立新档案并开始看诊录入。</p>
          <div className="flex justify-center gap-3">
            <button
              onClick={() => onAddNewPatientModal(searchTerm.trim())}
              className="bg-emerald-700 hover:bg-emerald-600 text-white px-5 py-2.5 rounded-xl font-medium text-sm flex items-center space-x-2 shadow"
            >
              <PlusCircle className="w-4 h-4" />
              <span>立即新建「{searchTerm.trim()}」并看诊</span>
            </button>
          </div>
        </div>
      )}

      {/* Patient List Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center space-x-2">
          <h3 className="text-lg font-bold text-slate-800">
            {searchTerm ? `检索结果 (${filteredPatients.length})` : `全部患者档案 (${patients.length})`}
          </h3>
          <span className="text-xs text-slate-500 bg-slate-200 px-2 py-0.5 rounded-full">按最后就诊排序</span>
        </div>
      </div>

      {/* Patient List (WeChat UI - Image & Name Only) */}
      {filteredPatients.length === 0 && !searchTerm ? (
        <div className="text-center py-16 bg-white rounded-2xl border border-slate-200 shadow-sm">
          <User className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <p className="text-slate-600 font-medium">暂无患者档案</p>
          <p className="text-xs text-slate-400 mt-1">点击上方“新建患者”开始记录您的第一位中医病案。</p>
        </div>
      ) : (
        <div className="bg-white rounded-xl sm:rounded-2xl border border-[#EAEAEA] divide-y divide-[#EDEDED] overflow-hidden shadow-xs">
          {filteredPatients.map((patient, index) => {
            const patientPhoto = getPatientImage(patient.id);
            const avatarSrc = patientPhoto || getWeChatAvatarUrl(patient, index);

            return (
              <div
                key={patient.id}
                onClick={() => onViewPatientHistory(patient)}
                className="flex items-center gap-3.5 px-4 py-3 bg-white hover:bg-[#F5F5F5] active:bg-[#E6E6E6] cursor-pointer transition-colors select-none"
              >
                <div className="w-11 h-11 rounded-[6px] overflow-hidden shrink-0 bg-[#F2F2F2] border border-black/5">
                  <img
                    src={avatarSrc}
                    alt={patient.name}
                    className="w-full h-full object-cover block"
                  />
                </div>
                <span className="text-[16px] font-medium text-[#191919] truncate">
                  {patient.name}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
