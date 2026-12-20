import React, { useState, useEffect, useRef } from 'react';
import { FormulaTemplate, Patient, VisitRecord } from '../types';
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
  Trash2,
  AlertTriangle,
  MapPin,
  Tag,
  ShieldAlert,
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
  ensureNativeSaved,
  redownloadExportedFile,
  shareExportedFile,
  copyExportedText,
  getVisitExamSummaryText,
  getVisitPrescriptionSummaryText,
  normalizeVisitRecord,
  ExportedFilePayload,
} from '../utils/exportImport';
import { countFormulaImages } from '../utils/formulaImport';
import { ConfirmModal } from './ConfirmModal';

interface PatientHistoryModalProps {
  patient: Patient;
  visits: VisitRecord[];
  customFormulas?: FormulaTemplate[];
  onClose: () => void;
  onStartNewVisitForPatient: (patientId: string) => void;
  onEditVisit: (visit: VisitRecord) => void;
  onEditPatient?: (patient: Patient) => void;
  onDeletePatient?: (patientId: string) => void;
  onDeleteVisit?: (visitId: string) => void;
}

export const PatientHistoryModal: React.FC<PatientHistoryModalProps> = ({
  patient,
  visits,
  customFormulas = [],
  onClose,
  onStartNewVisitForPatient,
  onEditVisit,
  onEditPatient,
  onDeletePatient,
  onDeleteVisit,
}) => {
  const [isExportMenuOpen, setIsExportMenuOpen] = useState(false);
  const [includeCustomFormulasExport, setIncludeCustomFormulasExport] = useState(false);
  const [isExportingDoc, setIsExportingDoc] = useState(false);
  const [isExportingDocx, setIsExportingDocx] = useState(false);
  const [lastExported, setLastExported] = useState<ExportedFilePayload | null>(null);
  const [showPrintHelper, setShowPrintHelper] = useState(false);
  const [actionNotice, setActionNotice] = useState('');
  const [copiedFlag, setCopiedFlag] = useState(false);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const [confirmDeletePatient, setConfirmDeletePatient] = useState(false);
  const [confirmDeleteVisitId, setConfirmDeleteVisitId] = useState<string | null>(null);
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
  const customFormulaImagesCount = countFormulaImages(customFormulas);
  const activeExportFormulas = includeCustomFormulasExport ? customFormulas : [];
  const totalExportImagesCount =
    patientImagesCount + (includeCustomFormulasExport ? customFormulaImagesCount : 0);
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
    const rawPayload = buildPrintableHtmlPayload(singlePatientList, patientVisits, patient.name);
    const payload = await ensureNativeSaved(triggerDownload(rawPayload.blob, rawPayload.filename));
    const res = await shareExportedFile(payload);
    if (res === 'unsupported') {
      setLastExported(payload);
      setActionNotice('当前环境不支持直接拉起系统分享，已为您生成离线 A4 打印版网页，请用浏览器或 WPS 打开后打印。');
      scrollBodyTop();
    }
  };

  const handleDownloadPrintSheet = async () => {
    const rawPayload = buildPrintableHtmlPayload(singlePatientList, patientVisits, patient.name);
    const payload = await ensureNativeSaved(triggerDownload(rawPayload.blob, rawPayload.filename));
    setLastExported(payload);
    setActionNotice(
      payload.savedLocation
        ? `已保存 A4 打印单至 ${payload.savedLocation}`
        : '已生成 A4 打印版病历文件，可用手机浏览器或 WPS 打开直接打印 / 存为 PDF。'
    );
    scrollBodyTop();
  };

  const runSyncExport = async (fn: () => ExportedFilePayload) => {
    setActionNotice('');
    setCopiedFlag(false);
    try {
      const payload = await ensureNativeSaved(fn());
      setLastExported(payload);
      setIsExportMenuOpen(false);
      scrollBodyTop();
      if (payload.nativeError) {
        setActionNotice(`写入手机文档目录失败：${payload.nativeError}，请点击下方“系统分享”。`);
      }
    } catch (err) {
      console.error(err);
      setActionNotice('导出失败，请稍后重试。');
    }
  };

  const handleExportSingleDoc = async () => {
    setActionNotice('');
    setCopiedFlag(false);
    setIsExportingDoc(true);
    try {
      const payload = await ensureNativeSaved(
        await exportToDoc(singlePatientList, patientVisits, patient.name, activeExportFormulas)
      );
      setLastExported(payload);
      setIsExportMenuOpen(false);
      scrollBodyTop();
      if (payload.nativeError) {
        setActionNotice(`写入手机文档目录失败：${payload.nativeError}，请点击下方“系统分享”。`);
      }
    } catch (err) {
      console.error(err);
      setActionNotice('导出该患者 DOC 文档失败，请稍后重试。');
    } finally {
      setIsExportingDoc(false);
    }
  };

  const handleExportSingleDocx = async () => {
    setActionNotice('');
    setCopiedFlag(false);
    setIsExportingDocx(true);
    try {
      const payload = await ensureNativeSaved(
        await exportToDocx(singlePatientList, patientVisits, patient.name, activeExportFormulas)
      );
      setLastExported(payload);
      setIsExportMenuOpen(false);
      scrollBodyTop();
      if (payload.nativeError) {
        setActionNotice(`写入手机文档目录失败：${payload.nativeError}，请点击下方“系统分享”。`);
      }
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
      await redownloadExportedFile(lastExported);
      setActionNotice('当前应用环境不支持系统分享，已再次触发保存；若仍无反应可点击“复制内容”。');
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
          <div className="flex items-center space-x-1 sm:space-x-2 shrink-0 max-w-full justify-end print:hidden">
            <button
              type="button"
              onClick={handlePrint}
              className="flex items-center space-x-1 bg-emerald-800 hover:bg-emerald-700 text-emerald-100 px-2 sm:px-3 py-1 sm:py-2 rounded-xl text-xs font-medium transition border border-emerald-700 whitespace-nowrap shrink-0"
              title="打印医案"
            >
              <Printer className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-300 shrink-0" />
              <span className="hidden min-[400px]:inline">打印医案</span>
              <span className="min-[400px]:hidden">打印</span>
            </button>

            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setIsExportMenuOpen(prev => !prev)}
                className="flex items-center space-x-1 bg-amber-600 hover:bg-amber-500 text-white px-2 sm:px-3 py-1 sm:py-2 rounded-xl text-xs font-bold transition shadow-sm whitespace-nowrap shrink-0"
                title="导出此患者医案（含图片）"
              >
                <Download className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                <span className="hidden min-[400px]:inline">导出此患者</span>
                <span className="min-[400px]:hidden">导出</span>
                <ChevronDown className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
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
                          含 {totalExportImagesCount} 图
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
                    <label className="flex items-start space-x-2 bg-slate-50 border border-slate-200 hover:border-emerald-400 rounded-xl px-2.5 py-2 cursor-pointer transition">
                      <input
                        type="checkbox"
                        checked={includeCustomFormulasExport}
                        onChange={(e) => setIncludeCustomFormulasExport(e.target.checked)}
                        className="w-3.5 h-3.5 mt-0.5 accent-emerald-700 rounded shrink-0"
                      />
                      <span className="text-[11px] text-slate-700 leading-snug">
                        <strong className="text-slate-900">
                          方剂导入与自拟方导入的 TXT / JSON 或图片也一起导出
                        </strong>
                        <span className="block text-[10px] text-slate-500 mt-0.5">
                          含「导入方剂/自拟方」与「图片存方」（当前 {customFormulas.length} 首 / {customFormulaImagesCount} 图）
                        </span>
                      </span>
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          runSyncExport(() =>
                            exportToJson(singlePatientList, patientVisits, patient.name, activeExportFormulas)
                          )
                        }
                        className="bg-emerald-700 hover:bg-emerald-600 text-white py-2 px-2.5 rounded-xl text-xs font-bold transition flex items-center justify-center space-x-1.5"
                      >
                        <FileCode className="w-3.5 h-3.5 shrink-0" />
                        <span>JSON 备份</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleExportSingleDoc}
                        disabled={isExportingDoc}
                        className="bg-blue-700 hover:bg-blue-600 disabled:opacity-60 text-white py-2 px-2.5 rounded-xl text-xs font-bold transition flex items-center justify-center space-x-1.5"
                      >
                        <FileType2 className="w-3.5 h-3.5 shrink-0" />
                        <span>{isExportingDoc ? '生成中...' : 'DOC 文档'}</span>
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
                        onClick={() =>
                          runSyncExport(() =>
                            exportToXlsx(singlePatientList, patientVisits, patient.name, activeExportFormulas)
                          )
                        }
                        className="bg-green-700 hover:bg-green-600 text-white py-2 px-2.5 rounded-xl text-xs font-bold transition flex items-center justify-center space-x-1.5"
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
                        <span>XLSX 表格</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          runSyncExport(() =>
                            exportToCsv(singlePatientList, patientVisits, patient.name, activeExportFormulas)
                          )
                        }
                        className="bg-amber-700 hover:bg-amber-600 text-white py-2 px-2.5 rounded-xl text-xs font-bold transition flex items-center justify-center space-x-1.5"
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
                        <span>CSV 表格</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          runSyncExport(() =>
                            exportToMd(singlePatientList, patientVisits, patient.name, activeExportFormulas)
                          )
                        }
                        className="bg-teal-700 hover:bg-teal-600 text-white py-2 px-2.5 rounded-xl text-xs font-bold transition flex items-center justify-center space-x-1.5"
                      >
                        <FileText className="w-3.5 h-3.5 shrink-0" />
                        <span>MD 笔记</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          runSyncExport(() =>
                            exportToTxt(singlePatientList, patientVisits, patient.name, activeExportFormulas)
                          )
                        }
                        className="bg-slate-700 hover:bg-slate-600 text-white py-2 px-2.5 rounded-xl text-xs font-bold transition flex items-center justify-center space-x-1.5"
                      >
                        <FileText className="w-3.5 h-3.5 shrink-0" />
                        <span>TXT 文本</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          runSyncExport(() =>
                            exportToHtml(singlePatientList, patientVisits, patient.name, activeExportFormulas)
                          )
                        }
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
              className="text-emerald-300 hover:text-white p-1 sm:p-1.5 rounded-lg transition shrink-0 flex items-center justify-center"
              title="关闭"
              aria-label="关闭"
            >
              <X className="w-5 h-5 sm:w-6 sm:h-6" />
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
                  <p className="text-[11px] text-emerald-700 mt-0.5 break-all">
                    {lastExported.savedLocation
                      ? `已保存至：${lastExported.savedLocation}`
                      : '若手机端未自动弹出下载，请点击右侧“系统分享保存”或“复制内容”：'}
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
                  <span>系统分享 / 存到微信或WPS</span>
                </button>
                <button
                  type="button"
                  onClick={() => redownloadExportedFile(lastExported)}
                  className="bg-white hover:bg-emerald-100 text-emerald-900 border border-emerald-300 px-3 py-1.5 rounded-xl text-xs font-bold flex items-center space-x-1"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>再次保存</span>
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

          {/* Patient Dossier Profile Card (1. 患者信息) & Edit/Delete Controls */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1.5 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                  <span>
                    <strong className="text-slate-800">姓名：</strong>{patient.name}
                  </span>
                  <span>
                    <strong className="text-slate-800">性别年龄：</strong>{patient.gender} · {patient.age}岁
                  </span>
                  <span>
                    <strong className="text-slate-800">手机：</strong>{patient.phone || '未填写'}
                  </span>
                  <span>
                    <strong className="text-slate-800">建档：</strong>{patient.firstVisitDate}
                  </span>
                  <span>
                    <strong className="text-slate-800">简码：</strong>{patient.pinyin || '无'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1">
                    <ShieldAlert className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <strong className="text-slate-800">过敏史：</strong>{patient.allergies || '无'}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                    <strong className="text-slate-800">住址：</strong>{patient.address || '未填写'}
                  </span>
                </div>

                {patient.tags && patient.tags.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <Tag className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    {patient.tags.map((tag, idx) => (
                      <span
                        key={idx}
                        className="text-[11px] bg-slate-100 text-slate-700 px-2 py-0.5 rounded-md border border-slate-200 font-medium"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {(onEditPatient || onDeletePatient) && (
                <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto justify-end print:hidden">
                  {onEditPatient && (
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmDeletePatient(false);
                        onEditPatient(patient);
                      }}
                      className="h-9 px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition whitespace-nowrap"
                    >
                      <Edit3 className="w-3.5 h-3.5 shrink-0" />
                      <span>修改档案</span>
                    </button>
                  )}
                  {onDeletePatient && (
                    <button
                      type="button"
                      onClick={() => setConfirmDeletePatient(true)}
                      className="h-9 px-3 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition whitespace-nowrap"
                    >
                      <Trash2 className="w-3.5 h-3.5 shrink-0" />
                      <span>删除患者</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="font-bold text-slate-800 text-sm">诊疗时间轴</h4>
              <span className="text-[11px] text-slate-500 bg-slate-200 px-2 py-0.5 rounded-full">支持逐条修改或删除医案</span>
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
              {patientVisits.map((rawVisit, index) => {
                const visit = normalizeVisitRecord(rawVisit);
                const examSummary = getVisitExamSummaryText(visit);
                const rxSummary = getVisitPrescriptionSummaryText(visit, false);
                const examImages = visit.sectionImages?.exam || [];
                const rxImages = visit.sectionImages?.prescription || [];
                const displayVisitNo = `V${String(patientVisits.length - index).padStart(3, '0')}`;

                return (
                  <div key={visit.id} className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 pl-5 sm:p-5 sm:pl-6 relative overflow-hidden print-visit-card">
                    <div className="absolute top-0 left-0 w-1.5 h-full bg-emerald-700 print:hidden"></div>

                    {/* Visit Header */}
                    <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3.5 border-b border-slate-100">
                      <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 min-w-0">
                        <span className="text-xs bg-emerald-100 text-emerald-800 px-2.5 py-1 rounded-lg font-bold shrink-0">
                          {visit.visitType}
                        </span>
                        <span className="text-sm font-bold text-slate-800 inline-flex items-center gap-1.5 tabular-nums whitespace-nowrap">
                          <Calendar className="w-4 h-4 text-emerald-700 shrink-0" />
                          <span>{visit.date}</span>
                        </span>
                        <span
                          className="text-[11px] font-mono font-semibold text-slate-500 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-md tabular-nums whitespace-nowrap shrink-0"
                          title={`原始医案ID: ${visit.id}`}
                        >
                          编号: {displayVisitNo}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto justify-end print:hidden">
                        <button
                          type="button"
                          onClick={() => onEditVisit(visit)}
                          className="h-9 px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition whitespace-nowrap"
                          title="修改此条看诊资料"
                        >
                          <Edit3 className="w-3.5 h-3.5 shrink-0" />
                          <span>修改此医案</span>
                        </button>
                        {onDeleteVisit && (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteVisitId(visit.id)}
                            className="h-9 px-3 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition whitespace-nowrap"
                            title="删除此条看诊记录"
                          >
                            <Trash2 className="w-3.5 h-3.5 shrink-0" />
                            <span>删除此医案</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* 2. 诊疗记录 */}
                    <div className="my-4 bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-3 text-xs">
                      <span className="font-bold text-emerald-800 block">【诊疗记录】</span>
                      {examImages.length > 0 && (
                        <div className="pb-3 border-b border-slate-200/80">
                          <span className="text-xs font-bold text-emerald-900 flex items-center mb-2">
                            <ImageIcon className="w-3.5 h-3.5 mr-1 shrink-0" />
                            舌苔照片/患者面象/病情/医院化验单/检查报告图片 ({examImages.length}张)：
                          </span>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            {examImages.map((img, i) => (
                              <button
                                key={i}
                                type="button"
                                onClick={() => setLightboxImage(img)}
                                className="block aspect-square rounded-lg overflow-hidden border border-slate-200 bg-white hover:opacity-90 transition shadow-xs group cursor-zoom-in relative"
                                title="点击放大查看图片"
                              >
                                <img src={img} alt={`诊疗图片 ${i + 1}`} className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                                <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center pointer-events-none">
                                  <span className="bg-black/60 text-white text-[10px] px-1.5 py-0.5 rounded-full font-bold">放大</span>
                                </div>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                      <p className="text-slate-800 whitespace-pre-wrap leading-relaxed">
                        {examSummary || (examImages.length > 0 ? '详见上方诊疗图片' : '无')}
                      </p>
                    </div>

                    {/* 3. 处方用药与医嘱 */}
                    <div className="bg-emerald-50/50 border border-emerald-100 rounded-xl p-4 space-y-3 text-xs">
                      <span className="font-bold text-emerald-900 block">【处方用药与医嘱】</span>
                      <div className="text-slate-700 bg-white p-3 rounded-xl border border-emerald-200">
                        <p className="whitespace-pre-wrap leading-relaxed">
                          {rxSummary || (rxImages.length > 0 ? '详见下方处方图片' : '无')}
                        </p>
                      </div>

                      {visit.advice && (
                        <div className="bg-amber-50/70 p-3 rounded-xl border border-amber-200/80 space-y-1">
                          <span className="font-bold text-amber-900 block">患者备注：</span>
                          <p className="text-slate-800 whitespace-pre-wrap leading-relaxed">
                            {visit.advice}
                          </p>
                        </div>
                      )}

                      {rxImages.length > 0 && (
                        <div className="pt-2 border-t border-emerald-100">
                          <span className="text-xs font-bold text-emerald-900 flex items-center mb-2">
                            <ImageIcon className="w-3.5 h-3.5 mr-1 shrink-0" />
                            手写处方笺 / 药方拍照图片 ({rxImages.length}张)：
                          </span>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            {rxImages.map((img, i) => (
                              <button
                                key={i}
                                type="button"
                                onClick={() => setLightboxImage(img)}
                                className="block aspect-square rounded-lg overflow-hidden border border-emerald-200 bg-white hover:opacity-90 transition shadow-xs group cursor-zoom-in relative"
                                title="点击放大查看图片"
                              >
                                <img src={img} alt={`处方图片 ${i + 1}`} className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                                <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center pointer-events-none">
                                  <span className="bg-black/60 text-white text-[10px] px-1.5 py-0.5 rounded-full font-bold">放大</span>
                                </div>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Image Preview Lightbox */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 select-none"
          onClick={() => setLightboxImage(null)}
        >
          <div
            className="relative max-w-4xl max-h-[92vh] flex flex-col items-center"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLightboxImage(null)}
              className="absolute -top-11 right-0 sm:-right-4 bg-white/20 hover:bg-white/40 text-white p-2 rounded-full backdrop-blur-md transition shadow"
              title="关闭预览"
              aria-label="关闭预览"
            >
              <X className="w-5 h-5 sm:w-6 sm:h-6" />
            </button>
            <img
              src={lightboxImage}
              alt="放大查看病历照片"
              className="max-w-full max-h-[82vh] rounded-2xl object-contain shadow-2xl border border-white/20"
            />
            <div className="mt-3 flex items-center space-x-3 text-xs text-slate-300">
              <span>点击空白处关闭</span>
              <span>•</span>
              <a
                href={lightboxImage}
                target="_blank"
                rel="noreferrer"
                download="沐源医话_诊疗图片.jpg"
                className="text-amber-300 hover:text-amber-200 underline font-medium"
              >
                保存原图 / 新窗口查看
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Delete Patient Confirmation Modal */}
      <ConfirmModal
        isOpen={Boolean(confirmDeletePatient && onDeletePatient)}
        title="确认删除患者档案"
        message={
          <>
            确认永久删除患者「<strong className="text-slate-900">{patient.name}</strong>」及名下全部{' '}
            <strong className="text-red-600">{patientVisits.length}</strong> 条医案记录？删除后无法撤销，且会同步到云端。
          </>
        }
        confirmText="确认永久删除"
        onCancel={() => setConfirmDeletePatient(false)}
        onConfirm={() => {
          setConfirmDeletePatient(false);
          onDeletePatient?.(patient.id);
        }}
      />

      {/* Delete Visit Confirmation Modal */}
      <ConfirmModal
        isOpen={Boolean(confirmDeleteVisitId && onDeleteVisit)}
        title="确认删除此医案"
        message={(() => {
          const target = patientVisits.find((v) => v.id === confirmDeleteVisitId);
          return target ? (
            <>
              确认删除 <strong className="text-slate-900">{target.date}</strong> 的这条{' '}
              <strong className="text-emerald-800">{target.visitType}</strong> 医案记录？删除后无法恢复。
            </>
          ) : (
            '确认删除此条医案记录？删除后无法恢复。'
          );
        })()}
        confirmText="确认删除"
        onCancel={() => setConfirmDeleteVisitId(null)}
        onConfirm={() => {
          if (confirmDeleteVisitId) {
            onDeleteVisit?.(confirmDeleteVisitId);
          }
          setConfirmDeleteVisitId(null);
        }}
      />
    </div>
  );
};
