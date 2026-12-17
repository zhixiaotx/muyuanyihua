import React from 'react';
import { Patient, VisitRecord } from '../types';
import { X, Printer, Calendar, Stethoscope, BookOpen, Clock, Edit3, Image as ImageIcon } from 'lucide-react';

interface PatientHistoryModalProps {
  patient: Patient;
  visits: VisitRecord[];
  onClose: () => void;
  onStartNewVisitForPatient: (patientId: string) => void;
  onEditVisit: (visit: VisitRecord) => void;
}

export const PatientHistoryModal: React.FC<PatientHistoryModalProps> = ({
  patient,
  visits,
  onClose,
  onStartNewVisitForPatient,
  onEditVisit
}) => {
  const patientVisits = visits
    .filter(v => v.patientId === patient.id)
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-3xl max-w-4xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden border border-slate-100">
        {/* Header */}
        <div className="bg-emerald-900 text-white px-6 py-4 flex items-center justify-between flex-shrink-0">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-800 flex items-center justify-center font-bold text-amber-200">
              {patient.name.slice(0, 1)}
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h3 className="text-lg font-bold">{patient.name} 的中医电子医案档案</h3>
                <span className="text-xs bg-emerald-800 text-amber-200 px-2 py-0.5 rounded-full">
                  {patient.gender} · {patient.age}岁
                </span>
              </div>
              <p className="text-xs text-emerald-300">
                电话: {patient.phone || '无'} | 建档日期: {patient.firstVisitDate} | 共 {patientVisits.length} 次就诊记录
              </p>
            </div>
          </div>
          <div className="flex items-center space-x-2">
            <button
              onClick={handlePrint}
              className="flex items-center space-x-1 bg-emerald-800 hover:bg-emerald-700 text-emerald-100 px-3 py-2 rounded-xl text-xs font-medium transition border border-emerald-700"
            >
              <Printer className="w-4 h-4 text-amber-300" />
              <span>打印医案</span>
            </button>
            <button
              onClick={onClose}
              className="text-emerald-300 hover:text-white p-1 rounded-lg transition"
            >
              <X className="w-6 h-6" />
            </button>
          </div>
        </div>

        {/* Content Body / Timeline */}
        <div className="p-6 overflow-y-auto flex-1 space-y-6 bg-slate-50">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <h4 className="font-bold text-slate-800 text-sm">诊疗时间轴 (Chronological Medical Record)</h4>
              <span className="text-xs text-slate-500 bg-slate-200 px-2 py-0.5 rounded-full">支持复诊修改与自定义内容</span>
            </div>
            <button
              onClick={() => onStartNewVisitForPatient(patient.id)}
              className="bg-emerald-700 hover:bg-emerald-600 text-white px-4 py-2 rounded-xl text-xs font-bold transition shadow-sm flex items-center space-x-1"
            >
              <Stethoscope className="w-4 h-4" />
              <span>+ 为此患者添加新复诊</span>
            </button>
          </div>

          {patientVisits.length === 0 ? (
            <div className="text-center py-16 bg-white rounded-2xl border border-slate-200">
              <Clock className="w-12 h-12 text-slate-300 mx-auto mb-3" />
              <p className="text-slate-600 font-medium">该患者暂无看诊记录</p>
              <p className="text-xs text-slate-400 mt-1">点击上方按钮开始第一次四诊录入。</p>
            </div>
          ) : (
            <div className="space-y-6">
              {patientVisits.map((visit) => (
                <div key={visit.id} className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 relative overflow-hidden">
                  <div className="absolute top-0 left-0 w-2 h-full bg-emerald-700"></div>
                  
                  {/* Visit Header */}
                  <div className="flex flex-wrap items-center justify-between pb-4 border-b border-slate-100 gap-2">
                    <div className="flex items-center space-x-3">
                      <span className="text-xs bg-emerald-100 text-emerald-800 px-2.5 py-1 rounded-lg font-bold">
                        {visit.visitType}
                      </span>
                      <span className="text-sm font-bold text-slate-800 flex items-center">
                        <Calendar className="w-4 h-4 mr-1 text-emerald-700" />
                        {visit.date}
                      </span>
                    </div>
                    <div className="flex items-center space-x-2">
                      <button
                        onClick={() => onEditVisit(visit)}
                        className="text-xs bg-slate-100 hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 px-3 py-1.5 rounded-xl font-medium transition flex items-center space-x-1 border border-slate-200"
                        title="修改此条看诊资料"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>修改此医案</span>
                      </button>
                      <span className="text-xs text-slate-400 font-mono">编号: {visit.id}</span>
                    </div>
                  </div>

                  {/* Four Examinations Section */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 my-4 text-xs">
                    <div className="bg-slate-50 p-3 rounded-xl border border-slate-100 space-y-1.5">
                      <span className="font-bold text-emerald-800 uppercase">【望、闻诊】</span>
                      <p><strong className="text-slate-600">面色神态：</strong>{visit.wangZhen.complexion || '无'}，{visit.wangZhen.spirit || ''}</p>
                      <p><strong className="text-slate-600">舌象：</strong>舌质 {visit.wangZhen.tongueBody || '无'}，苔 {visit.wangZhen.tongueCoat || '无'}</p>
                      {visit.wangZhen.sublingual && <p><strong className="text-slate-600">舌下络脉：</strong>{visit.wangZhen.sublingual}</p>}
                      {visit.wangZhen.customNote && <p className="text-emerald-900 bg-emerald-50 p-1.5 rounded border border-emerald-100"><strong>望诊补充：</strong>{visit.wangZhen.customNote}</p>}
                      <p><strong className="text-slate-600">语音呼吸：</strong>{visit.wenZhen.voice || '无'}，{visit.wenZhen.breath || ''}</p>
                      {visit.wenZhen.customNote && <p className="text-emerald-900 bg-emerald-50 p-1.5 rounded border border-emerald-100"><strong>闻诊补充：</strong>{visit.wenZhen.customNote}</p>}
                    </div>

                    <div className="bg-slate-50 p-3 rounded-xl border border-slate-100 space-y-1.5">
                      <span className="font-bold text-emerald-800 uppercase">【问、切诊】</span>
                      <p><strong className="text-slate-600">主诉：</strong>{visit.wenZhenInquiry.chiefComplaint || '无'}</p>
                      <p><strong className="text-slate-600">现病史：</strong>{visit.wenZhenInquiry.presentIllness || '无'}</p>
                      {visit.wenZhenInquiry.customNote && <p className="text-emerald-900 bg-emerald-50 p-1.5 rounded border border-emerald-100"><strong>问诊补充：</strong>{visit.wenZhenInquiry.customNote}</p>}
                      <p><strong className="text-slate-600">全身症状：</strong>寒热: {visit.wenZhenInquiry.coldHeat || '无'} | 饮食: {visit.wenZhenInquiry.dietDigest || '无'} | 睡眠: {visit.wenZhenInquiry.sleep || '无'}</p>
                      <p><strong className="text-slate-600">脉象体查：</strong><span className="text-emerald-900 font-bold">{visit.qieZhen.pulse || '无'}</span></p>
                      {visit.qieZhen.customNote && <p className="text-emerald-900 bg-emerald-50 p-1.5 rounded border border-emerald-100"><strong>切诊补充：</strong>{visit.qieZhen.customNote}</p>}
                    </div>
                  </div>

                  {/* Diagnosis & Formula */}
                  <div className="bg-emerald-50/50 border border-emerald-100 rounded-xl p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="text-xs text-emerald-700 font-bold uppercase">中医诊断与辨证：</span>
                        <div className="text-sm font-bold text-slate-900 mt-0.5">
                          {visit.diagnosis} <span className="text-emerald-800 font-medium">({visit.syndrome})</span>
                        </div>
                      </div>
                      <div className="text-right">
                        <span className="text-xs text-emerald-700 font-bold uppercase">处方：</span>
                        <div className="text-sm font-bold text-slate-900 mt-0.5">{visit.formulaName} ({visit.dosesCount}剂)</div>
                      </div>
                    </div>

                    {visit.pathogenesis && (
                      <p className="text-xs text-slate-600 italic">
                        <strong>病机分析：</strong>{visit.pathogenesis}
                      </p>
                    )}

                    {/* Herbs Grid */}
                    <div className="pt-2 border-t border-emerald-100">
                      <span className="text-xs font-bold text-slate-700 block mb-1.5">处方药味：</span>
                      <div className="flex flex-wrap gap-2">
                        {visit.herbs.map((h, i) => (
                          <div key={i} className="bg-white border border-emerald-200 px-2.5 py-1 rounded-lg text-xs font-medium shadow-2xs">
                            <span className="text-slate-800 font-bold">{h.name}</span>
                            <span className="text-emerald-700 ml-1 font-mono font-bold">{h.dosage}</span>
                            {h.note && <span className="text-amber-700 ml-0.5">({h.note})</span>}
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Attached Images Section */}
                    {visit.images && visit.images.length > 0 && (
                      <div className="pt-3 border-t border-emerald-100">
                        <span className="text-xs font-bold text-emerald-900 flex items-center mb-2">
                          <ImageIcon className="w-3.5 h-3.5 mr-1" />
                          诊疗本地照片 (舌苔/检查单等 {visit.images.length}张)：
                        </span>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          {visit.images.map((img, i) => (
                            <a key={i} href={img} target="_blank" rel="noopener noreferrer" className="block aspect-square rounded-lg overflow-hidden border border-emerald-200 bg-white hover:opacity-90 transition shadow-xs">
                              <img src={img} alt={`医案照片 ${i + 1}`} className="w-full h-full object-cover" />
                            </a>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Custom Content / Notes */}
                    {visit.customContent && (
                      <div className="pt-3 border-t border-emerald-100 text-xs text-slate-700 bg-white p-3 rounded-xl border border-emerald-200">
                        <strong className="text-emerald-900 block mb-1">医生自定义补充与随记：</strong>
                        <p className="whitespace-pre-wrap">{visit.customContent}</p>
                      </div>
                    )}

                    {/* Usage & Advice */}
                    <div className="text-xs text-slate-600 pt-2 flex flex-wrap gap-4 border-t border-emerald-100">
                      <span><strong>煎服法：</strong>{visit.usage}</span>
                      <span><strong>医嘱：</strong>{visit.advice}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
