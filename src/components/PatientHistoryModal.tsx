import React, { useState, useEffect, useRef } from 'react';
import { Patient, VisitRecord } from '../types';
import {
  X,
  Printer,
  Calendar,
  Stethoscope,
  Clock,
  Edit3,
  Image as ImageIcon,
  Download,
  ChevronDown,
  FileCode,
  FileText,
  FileSpreadsheet,
  FileType2,
  Globe,
  Share2,
  Copy,
  Check,
} from 'lucide-react';
import {
  exportToJson,
  exportToTxt,
  exportToMd,
  exportToDoc,
  exportToDocx,
  exportToXlsx,
  exportToCsv,
  exportToHtml,
  buildPrintableHtmlPayload,
  triggerDownload,
  redownloadExportedFile,
  shareExportedFile,
  copyExportedText,
  ExportedFilePayload,
} from '../utils/exportImport';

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
  const [isExportMenuOpen, setIsExportMenuOpen] = useState(false);
  const [isExportingDocx, setIsExportingDocx] = useState(false);
  const [lastExported, setLastExported] = useState<ExportedFilePayload | null>(null);
  const [showPrintHelper, setShowPrintHelper] = useState(false);
  const [actionNotice, setActionNotice] = useState('');
  const [copiedFlag, setCopiedFlag] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);

  const scrollBodyTop = () => {
    bodyRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    document.body.classList.add('muyuan-printing-modal');
    return () => {
      document.body.classList.remove('muyuan-printing-modal');
    };
  }, []);

  const patientVisits = visits
    .filter(v => v.patientId === patient.id)
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  const patientImagesCount = patientVisits.reduce((sum, v) => sum + (v.images?.length || 0), 0);
  const singlePatientList = [patient];

  const handlePrint = () => {
    setActionNotice('');
    let didOpenPrint = false;
    const onBeforePrint = () => {
      didOpenPrint = true;
    };
    window.addEventListener('beforeprint', onBeforePrint, { once: true });
    try {
      window.print();
    } catch {
      didOpenPrint = false;
    }

    const isTouchOrMobile =
      window.innerWidth < 768 ||
      (typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent));

    window.setTimeout(() => {
      window.removeEventListener('beforeprint', onBeforePrint);
      if (!didOpenPrint || isTouchOrMobile) {
        setShowPrintHelper(true);
        scrollBodyTop();
      }
    }, 260);
  };

  const handleSharePrintSheet = async () => {
    const payload = buildPrintableHtmlPayload(singlePatientList, patientVisits, patient.name);
    const res = await shareExportedFile(payload);
    if (res === 'unsupported') {
      triggerDownload(payload.blob, payload.filename);
      setLastExported(payload);
      setActionNotice('当前环境不支持直接拉起系统分享，已为您生成离线 A4 打印版网页，请用浏览器或 WPS 打开后打印。');
      scrollBodyTop();
    }
  };

  const handleDownloadPrintSheet = () => {
    const payload = buildPrintableHtmlPayload(singlePatientList, patientVisits, patient.name);
    triggerDownload(payload.blob, payload.filename);
    setLastExported(payload);
    setActionNotice('已生成 A4 打印版病历文件，可用手机浏览器或 WPS 打开直接打印 / 存为 PDF。');
    scrollBodyTop();
  };

  const runSyncExport = (fn: () => ExportedFilePayload) => {
    setActionNotice('');
    setCopiedFlag(false);
    try {
      const payload = fn();
      setLastExported(payload);
      setIsExportMenuOpen(false);
      scrollBodyTop();
    } catch (err) {
      console.error(err);
      setActionNotice('导出失败，请稍后重试。');
    }
  };

  const handleExportSingleDocx = async () => {
    setActionNotice('');
    setCopiedFlag(false);
    setIsExportingDocx(true);
    try {
      const payload = await exportToDocx(singlePatientList, patientVisits, patient.name);
      setLastExported(payload);
      setIsExportMenuOpen(false);
      scrollBodyTop();
    } catch (err) {
      console.error(err);
      setActionNotice('导出该患者 DOCX 文档失败，请稍后重试。');
    } finally {
      setIsExportingDocx(false);
    }
  };

  const handleShareLastExport = async () => {
    if (!lastExported) return;
    const res = await shareExportedFile(lastExported);
    if (res === 'unsupported') {
      redownloadExportedFile(lastExported);
      setActionNotice('当前应用环境不支持系统分享，已再次触发浏览器下载；若仍无反应可点击“复制内容”。');
    }
  };

  const handleCopyLastExport = async () => {
    if (!lastExported) return;
    const ok = await copyExportedText(lastExported);
    if (ok) {
      setCopiedFlag(true);
      window.setTimeout(() => setCopiedFlag(false), 2000);
    } else {
      setActionNotice('复制失败，请手动重试或点击系统分享。');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 overflow-y-auto print-modal-backdrop">
      <div className="bg-white rounded-2xl sm:rounded-3xl max-w-4xl w-full max-h-[92vh] sm:max-h-[90vh] flex flex-col shadow-2xl overflow-hidden border border-slate-100 print-modal-card">
        {/* Header */}
        <div className="bg-emerald-900 text-white px-3.5 sm:px-6 py-3 sm:py-4 flex flex-wrap items-center justify-between gap-2 flex-shrink-0 relative print-modal-header">
          <div className="flex items-center space-x-2.5 sm:space-x-3 min-w-0 flex-1">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-emerald-800 flex items-center justify-center font-bold text-amber-200 shrink-0 print:hidden">
              {patient.name.slice(0, 1)}
            </div>
            <div className="min-w-0">
              <div className="flex items-center space-x-2 flex-wrap gap-y-1">
                <h3 className="text-sm sm:text-lg font-bold truncate">{patient.name} 的中医电子医案档案</h3>
                <span className="text-[11px] sm:text-xs bg-emerald-800 text-amber-200 px-2 py-0.5 rounded-full shrink-0">
                  {patient.gender} · {patient.age}岁
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-emerald-300 truncate">
                电话: {patient.phone || '无'} | 建档日期: {patient.firstVisitDate} | 共 {patientVisits.length} 次就诊记录
              </p>
            </div>
          </div>
          <div className="flex items-center space-x-1.5 sm:space-x-2 shrink-0 w-full sm:w-auto justify-end print:hidden">
            <button
              type="button"
              onClick={handlePrint}
              className="flex items-center space-x-1 bg-emerald-800 hover:bg-emerald-700 text-emerald-100 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl text-xs font-medium transition border border-emerald-700 whitespace-nowrap"
            >
              <Printer className="w-4 h-4 text-amber-300 shrink-0" />
              <span>打印医案</span>
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setIsExportMenuOpen(prev => !prev)}
                className="flex items-center space-x-1 bg-amber-600 hover:bg-amber-500 text-white px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl text-xs font-bold transition shadow-sm whitespace-nowrap"
                title="导出此患者医案（含图片）"
              >
                <Download className="w-4 h-4 shrink-0" />
                <span>导出此患者</span>
                <ChevronDown className="w-3.5 h-3.5 shrink-0" />
              </button>

              {isExportMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40 bg-black/35 sm:bg-transparent"
                    onClick={() => setIsExportMenuOpen(false)}
                  />
                  <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[calc(100vw-2rem)] max-w-sm sm:left-auto sm:top-auto sm:translate-x-0 sm:translate-y-0 sm:absolute sm:right-0 sm:mt-2 sm:w-80 bg-white text-slate-800 rounded-2xl shadow-2xl border border-slate-200 p-3.5 z-50 space-y-2.5 max-h-[85vh] sm:max-h-[70vh] overflow-y-auto">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2 gap-2">
                      <span className="text-xs font-bold text-slate-800 truncate">导出 {patient.name} 全部医案</span>
                      <div className="flex items-center space-x-1.5 shrink-0">
                        <span className="inline-flex items-center text-[10px] bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full font-semibold">
                          <ImageIcon className="w-3 h-3 mr-1" />
                          含 {patientImagesCount} 图
                        </span>
                        <button
                          type="button"
                          onClick={() => setIsExportMenuOpen(false)}
                          className="sm:hidden text-slate-400 hover:text-slate-700 p-0.5 rounded-md"
                          aria-label="关闭导出菜单"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-500 leading-snug">
                      该患者所有就诊记录及舌苔/检查单图片将随文档一并导出：
                    </p>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => runSyncExport(() => exportToJson(singlePatientList, patientVisits, patient.name))}
                        className="bg-emerald-700 hover:bg-emerald-600 text-white py-2 px-2.5 rounded-xl text-xs font-bold transition flex items-center justify-center space-x-1.5"
                      >
                        <FileCode className="w-3.5 h-3.5 shrink-0" />
                        <span>JSON 备份</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => runSyncExport(() => exportToDoc(singlePatientList, patientVisits, patient.name))}
                        className="bg-blue-700 hover:bg-blue-600 text-white py-2 px-2.5 rounded-xl text-xs font-bold transition flex items-center justify-center space-x-1.5"
                      >
                        <FileType2 className="w-3.5 h-3.5 shrink-0" />
                        <span>DOC 文档</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleExportSingleDocx}
                        disabled={isExportingDocx}
                        className="bg-sky-700 hover:bg-sky-600 disabled:opacity-60 text-white py-2 px-2.5 rounded-xl text-xs font-bold transition flex items-center justify-center space-x-1.5"
                      >
                        <FileType2 className="w-3.5 h-3.5 shrink-0" />
                        <span>{isExportingDocx ? '生成中...' : 'DOCX 文档'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => runSyncExport(() => exportToXlsx(singlePatientList, patientVisits, patient.name))}
                        className="bg-green-700 hover:bg-green-600 text-white py-2 px-2.5 rounded-xl text-xs font-bold transition flex items-center justify-center space-x-1.5"
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
                        <span>XLSX 表格</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => runSyncExport(() => exportToCsv(singlePatientList, patientVisits, patient.name))}
                        className="bg-amber-700 hover:bg-amber-600 text-white py-2 px-2.5 rounded-xl text-xs font-bold transition flex items-center justify-center space-x-1.5"
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
                        <span>CSV 表格</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => runSyncExport(() => exportToMd(singlePatientList, patientVisits, patient.name))}
                        className="bg-teal-700 hover:bg-teal-600 text-white py-2 px-2.5 rounded-xl text-xs font-bold transition flex items-center justify-center space-x-1.5"
                      >
                        <FileText className="w-3.5 h-3.5 shrink-0" />
                        <span>MD 笔记</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => runSyncExport(() => exportToTxt(singlePatientList, patientVisits, patient.name))}
                        className="bg-slate-700 hover:bg-slate-600 text-white py-2 px-2.5 rounded-xl text-xs font-bold transition flex items-center justify-center space-x-1.5"
                      >
                        <FileText className="w-3.5 h-3.5 shrink-0" />
                        <span>TXT 文本</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => runSyncExport(() => exportToHtml(singlePatientList, patientVisits, patient.name))}
                        className="bg-indigo-700 hover:bg-indigo-600 text-white py-2 px-2.5 rounded-xl text-xs font-bold transition flex items-center justify-center space-x-1.5"
                      >
                        <Globe className="w-3.5 h-3.5 shrink-0" />
                        <span>HTML 病历</span>
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>

            <button
              onClick={onClose}
              className="text-emerald-300 hover:text-white p-1 rounded-lg transition shrink-0"
            >
              <X className="w-6 h-6" />
            </button>
          </div>
        </div>

        {/* Content Body / Timeline */}
        <div ref={bodyRef} className="p-3.5 sm:p-6 overflow-y-auto flex-1 space-y-4 sm:space-y-6 bg-slate-50 print-modal-body">
          {/* Mobile Print Helper Banner */}
          {showPrintHelper && (
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3.5 space-y-2.5 print:hidden">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h4 className="text-xs sm:text-sm font-bold text-amber-900">手机端打印 / 存为 PDF 助手</h4>
                  <p className="text-[11px] text-amber-800 mt-0.5 leading-snug">
                    部分手机内置浏览器或安卓App拦截了系统直接打印。您可通过下方按钮直接分享到打印机/微信/WPS，或下载 A4 打印版病历单：
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPrintHelper(false)}
                  className="text-amber-600 hover:text-amber-900 p-0.5"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    try { window.print(); } catch { /* ignore */ }
                  }}
                  className="bg-amber-600 hover:bg-amber-500 text-white px-3 py-1.5 rounded-xl text-xs font-bold flex items-center space-x-1"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>调用系统打印 / 存PDF</span>
                </button>
                <button
                  type="button"
                  onClick={handleSharePrintSheet}
                  className="bg-emerald-700 hover:bg-emerald-600 text-white px-3 py-1.5 rounded-xl text-xs font-bold flex items-center space-x-1"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>分享至打印机 / 微信 / WPS</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadPrintSheet}
                  className="bg-white hover:bg-amber-100 text-amber-900 border border-amber-300 px-3 py-1.5 rounded-xl text-xs font-bold flex items-center space-x-1"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>下载 A4 打印单 (.html)</span>
                </button>
              </div>
            </div>
          )}

          {/* Export Ready & Mobile Fallback Bar */}
          {lastExported && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3.5 space-y-2 print:hidden">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-emerald-900 truncate">
                    已生成导出文件：{lastExported.filename}（{lastExported.sizeLabel}）
                  </p>
                  <p className="text-[11px] text-emerald-700 mt-0.5">
                    若手机端未自动弹出下载，请点击右侧“系统分享保存”或“复制内容”：
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setLastExported(null)}
                  className="text-emerald-600 hover:text-emerald-900 p-0.5 shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleShareLastExport}
                  className="bg-emerald-700 hover:bg-emerald-600 text-white px-3 py-1.5 rounded-xl text-xs font-bold flex items-center space-x-1"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>系统分享 / 存到手机</span>
                </button>
                <button
                  type="button"
                  onClick={() => redownloadExportedFile(lastExported)}
                  className="bg-white hover:bg-emerald-100 text-emerald-900 border border-emerald-300 px-3 py-1.5 rounded-xl text-xs font-bold flex items-center space-x-1"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>再次下载</span>
                </button>
                {lastExported.isText && (
                  <button
                    type="button"
                    onClick={handleCopyLastExport}
                    className="bg-white hover:bg-emerald-100 text-emerald-900 border border-emerald-300 px-3 py-1.5 rounded-xl text-xs font-bold flex items-center space-x-1"
                  >
                    {copiedFlag ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedFlag ? '已复制全文' : '复制内容'}</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {actionNotice && (
            <div className="bg-blue-50 border border-blue-200 text-blue-800 px-3.5 py-2.5 rounded-xl text-xs font-medium print:hidden">
              {actionNotice}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="font-bold text-slate-800 text-sm">诊疗时间轴</h4>
              <span className="text-[11px] text-slate-500 bg-slate-200 px-2 py-0.5 rounded-full">支持复诊修改与自定义内容</span>
            </div>
            <button
              onClick={() => onStartNewVisitForPatient(patient.id)}
              className="bg-emerald-700 hover:bg-emerald-600 text-white px-3.5 py-2 rounded-xl text-xs font-bold transition shadow-sm flex items-center space-x-1 whitespace-nowrap"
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
            <div className="space-y-4 sm:space-y-6">
              {patientVisits.map((visit) => (
                <div key={visit.id} className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-6 relative overflow-hidden print-visit-card">
                  <div className="absolute top-0 left-0 w-2 h-full bg-emerald-700 print:hidden"></div>
                  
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
                        className="text-xs bg-slate-100 hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 px-3 py-1.5 rounded-xl font-medium transition flex items-center space-x-1 border border-slate-200 print:hidden"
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
                      <div className="sm:text-right">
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
