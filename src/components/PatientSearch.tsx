import React, { useState } from 'react';
import { Patient, VisitRecord } from '../types';
import { Search, UserPlus, FileText, Calendar, ChevronRight, Phone, Tag, User, Clock, Trash2, PlusCircle } from 'lucide-react';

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
      p.name.toLowerCase().includes(term) ||
      p.phone.includes(term) ||
      p.pinyin.toLowerCase().includes(term) ||
      p.tags.some(t => t.toLowerCase().includes(term))
    );
  });

  // Get last visit for each patient
  const getLastVisit = (patientId: string) => {
    const patientVisits = visits.filter(v => v.patientId === patientId);
    if (patientVisits.length === 0) return null;
    // Sort by date desc
    return patientVisits.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())[0];
  };

  const exactMatch = patients.some(p => p.name === searchTerm.trim());

  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-4 pt-4 sm:pt-6 pb-28 md:pb-8">
      {/* Search Header Hero */}
      <div className="bg-gradient-to-r from-emerald-800 to-teal-900 rounded-2xl p-6 md:p-8 text-white shadow-lg mb-8">
        <div className="max-w-2xl mx-auto text-center space-y-3">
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
              placeholder="请输入患者姓名（如：符琼松、张三）、手机号或拼音首字母..."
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
        <button
          onClick={() => onAddNewPatientModal()}
          className="text-xs bg-emerald-700 hover:bg-emerald-600 text-white px-3 py-1.5 rounded-lg font-medium flex items-center space-x-1 transition shadow-sm"
        >
          <UserPlus className="w-3.5 h-3.5" />
          <span>新建患者</span>
        </button>
      </div>

      {/* Patient Cards Grid */}
      {filteredPatients.length === 0 && !searchTerm ? (
        <div className="text-center py-16 bg-white rounded-2xl border border-slate-200 shadow-sm">
          <User className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <p className="text-slate-600 font-medium">暂无患者档案</p>
          <p className="text-xs text-slate-400 mt-1">点击上方“新建患者”开始记录您的第一位中医病案。</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredPatients.map(patient => {
            const lastVisit = getLastVisit(patient.id);
            const visitCount = visits.filter(v => v.patientId === patient.id).length;

            return (
              <div
                key={patient.id}
                className="bg-white rounded-2xl border border-slate-200 hover:border-emerald-500 shadow-sm hover:shadow-md transition-all p-5 flex flex-col justify-between group"
              >
                <div>
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="flex items-center space-x-2">
                        <h4 className="text-lg font-bold text-slate-900 group-hover:text-emerald-800 transition">
                          {patient.name}
                        </h4>
                        <span className="text-xs bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full font-medium">
                          {patient.gender} · {patient.age}岁
                        </span>
                      </div>
                      <div className="flex items-center space-x-2 text-xs text-slate-500 mt-1">
                        <Phone className="w-3.5 h-3.5 text-slate-400" />
                        <span>{patient.phone || '未填手机号'}</span>
                      </div>
                    </div>
                    <div className="flex items-center space-x-1">
                      <button
                        onClick={() => onViewPatientHistory(patient)}
                        className="text-xs bg-slate-100 hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 p-2 rounded-lg transition"
                        title="查看历史医案"
                      >
                        <FileText className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => onDeletePatient(patient.id)}
                        className="text-xs bg-slate-100 hover:bg-red-50 text-slate-400 hover:text-red-600 p-2 rounded-lg transition"
                        title="删除患者档案"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Tags */}
                  {patient.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-3">
                      {patient.tags.map((tag, idx) => (
                        <span key={idx} className="text-[11px] bg-emerald-50 text-emerald-800 px-2 py-0.5 rounded-md font-medium border border-emerald-100">
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Last Visit Summary box */}
                  <div className="mt-4 pt-3 border-t border-slate-100 text-xs">
                    {lastVisit ? (
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-slate-500">
                          <span className="flex items-center font-medium text-emerald-700">
                            <Clock className="w-3.5 h-3.5 mr-1" />
                            {lastVisit.date} ({lastVisit.visitType})
                          </span>
                          <span>共 {visitCount} 次诊疗</span>
                        </div>
                        <p className="text-slate-700 font-medium truncate">
                          诊断: {lastVisit.diagnosis || '未填'}
                        </p>
                        <p className="text-slate-500 truncate">
                          方剂: {lastVisit.formulaName || '未开方'}
                        </p>
                      </div>
                    ) : (
                      <div className="text-slate-400 italic py-1">
                        暂无看诊记录（建档日期: {patient.firstVisitDate}）
                      </div>
                    )}
                  </div>
                </div>

                {/* Actions Footer */}
                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                  <button
                    onClick={() => onViewPatientHistory(patient)}
                    className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 py-2 rounded-xl text-xs font-semibold text-center transition flex items-center justify-center space-x-1"
                  >
                    <span>历史医案 ({visitCount})</span>
                  </button>
                  <button
                    onClick={() => onStartNewConsultation()} // We can prefill patient inside ConsultationForm
                    className="flex-1 bg-emerald-700 hover:bg-emerald-600 text-white py-2 rounded-xl text-xs font-semibold text-center transition flex items-center justify-center space-x-1 shadow-sm"
                  >
                    <span>+ 开始看诊</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
