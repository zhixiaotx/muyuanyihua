import React, { useEffect, useRef, useState } from 'react';
import { FormulaTemplate, Patient, VisitRecord } from '../types';
import {
  X,
  Download,
  Upload,
  Check,
  FileText,
  FileCode,
  FileSpreadsheet,
  Globe,
  FileType2,
  Image as ImageIcon,
  Share2,
  Copy,
  Cloud,
  Archive,
  Lock,
} from 'lucide-react';
import {
  exportToJson,
  exportToSqliteZipBundle,
  exportToTxt,
  exportToMd,
  exportToDoc,
  exportToDocx,
  exportToXlsx,
  exportToCsv,
  exportToHtml,
  parseTextImport,
  parseBinaryFileImport,
  ParsedImportResult,
  ExportedFilePayload,
  ensureNativeSaved,
  redownloadExportedFile,
  shareExportedFile,
  copyExportedText,
} from '../utils/exportImport';
import { countFormulaImages } from '../utils/formulaImport';
import { ConfirmModal } from './ConfirmModal';
import {
  IDLE_IMPORT_STATUS,
  ImportProgressBanner,
  ImportStatusState,
} from './ImportProgressBanner';

interface BackupRestoreModalProps {
  patients: Patient[];
  visits: VisitRecord[];
  customFormulas?: FormulaTemplate[];
  onClose: () => void;
  onRestoreData: (
    patients: Patient[],
    visits: VisitRecord[],
    customFormulas?: FormulaTemplate[]
  ) => void;
  onOpenCloudSync?: () => void;
}

export const BackupRestoreModal: React.FC<BackupRestoreModalProps> = ({
  patients,
  visits,
  customFormulas = [],
  onClose,
  onRestoreData,
  onOpenCloudSync,
}) => {
  const [importText, setImportText] = useState('');
  const [pendingBinaryResult, setPendingBinaryResult] = useState<ParsedImportResult | null>(null);
  const [selectedFileName, setSelectedFileName] = useState('');
  const [importMode, setImportMode] = useState<'merge' | 'skip-duplicates' | 'replace'>('merge');
  const [zipEncryptEnabled, setZipEncryptEnabled] = useState(false);
  const [zipExportPassphrase, setZipExportPassphrase] = useState('');
  const [zipImportPassphrase, setZipImportPassphrase] = useState('');
  const [isExportingDoc, setIsExportingDoc] = useState(false);
  const [isExportingDocx, setIsExportingDocx] = useState(false);
  const [isExportingZip, setIsExportingZip] = useState(false);
  const [lastExported, setLastExported] = useState<ExportedFilePayload | null>(null);
  const [copiedFlag, setCopiedFlag] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [pendingImportResult, setPendingImportResult] = useState<ParsedImportResult | null>(null);
  const [includeCustomFormulasExport, setIncludeCustomFormulasExport] = useState(true);
  const [includeCustomFormulasImport, setIncludeCustomFormulasImport] = useState(true);
  const [importStatus, setImportStatus] = useState<ImportStatusState>(IDLE_IMPORT_STATUS);
  const closeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  const yieldToUi = () => new Promise<void>((resolve) => window.setTimeout(resolve, 40));
  const isImporting =
    importStatus.phase === 'starting' ||
    importStatus.phase === 'reading' ||
    importStatus.phase === 'parsing' ||
    importStatus.phase === 'importing';

  const visitImagesCount = visits.reduce((sum, v) => sum + (v.images?.length || 0), 0);
  const customFormulaImagesCount = countFormulaImages(customFormulas);
  const activeExportFormulas = includeCustomFormulasExport ? customFormulas : [];
  const totalImagesCount =
    visitImagesCount + (includeCustomFormulasExport ? customFormulaImagesCount : 0);

  const runSyncExport = async (fn: () => ExportedFilePayload) => {
    setErrorMsg('');
    setCopiedFlag(false);
    try {
      const payload = await ensureNativeSaved(fn());
      setLastExported(payload);
      if (payload.nativeError) {
        setErrorMsg(`写入手机存储遇到问题：${payload.nativeError}，请尝试点击“系统分享”。`);
      }
    } catch (err) {
      console.error(err);
      setErrorMsg('导出文件失败，请稍后重试。');
    }
  };

  const handleExportDoc = async () => {
    setErrorMsg('');
    setCopiedFlag(false);
    setIsExportingDoc(true);
    try {
      const payload = await ensureNativeSaved(
        await exportToDoc(patients, visits, undefined, activeExportFormulas)
      );
      setLastExported(payload);
      if (payload.nativeError) {
        setErrorMsg(`写入手机存储遇到问题：${payload.nativeError}，请尝试点击“系统分享”。`);
      }
    } catch (err) {
      console.error(err);
      setErrorMsg('生成 DOC 文档失败，请检查图片数据或稍后重试。');
    } finally {
      setIsExportingDoc(false);
    }
  };

  const handleExportDocx = async () => {
    setErrorMsg('');
    setCopiedFlag(false);
    setIsExportingDocx(true);
    try {
      const payload = await ensureNativeSaved(
        await exportToDocx(patients, visits, undefined, activeExportFormulas)
      );
      setLastExported(payload);
      if (payload.nativeError) {
        setErrorMsg(`写入手机存储遇到问题：${payload.nativeError}，请尝试点击“系统分享”。`);
      }
    } catch (err) {
      console.error(err);
      setErrorMsg('生成 DOCX 文档失败，请检查图片数据或稍后重试。');
    } finally {
      setIsExportingDocx(false);
    }
  };

  const handleExportZipBundle = async () => {
    setErrorMsg('');
    setCopiedFlag(false);
    if (zipEncryptEnabled && zipExportPassphrase.trim().length < 4) {
      setErrorMsg('已启用 ZIP 加密打包，请先设置至少 4 位的加密密码。');
      return;
    }
    setIsExportingZip(true);
    try {
      const payload = await ensureNativeSaved(
        await exportToSqliteZipBundle(
          undefined,
          includeCustomFormulasExport,
          zipEncryptEnabled ? zipExportPassphrase.trim() : undefined
        )
      );
      setLastExported(payload);
      if (payload.nativeError) {
        setErrorMsg(`写入本机存储遇到问题：${payload.nativeError}，请尝试点击“系统分享”。`);
      }
    } catch (err) {
      console.error(err);
      setErrorMsg(
        err instanceof Error ? err.message : '打包 ZIP 混合备份包失败，请稍后重试。'
      );
    } finally {
      setIsExportingZip(false);
    }
  };

  const handleShareLastExport = async () => {
    if (!lastExported) return;
    setErrorMsg('');
    const res = await shareExportedFile(lastExported);
    if (res === 'unsupported') {
      await redownloadExportedFile(lastExported);
      setErrorMsg('当前浏览环境不支持直接系统分享，已重新触发下载；如仍无效请点击“复制内容”。');
    }
  };

  const handleCopyLastExport = async () => {
    if (!lastExported) return;
    const ok = await copyExportedText(lastExported);
    if (ok) {
      setCopiedFlag(true);
      window.setTimeout(() => setCopiedFlag(false), 2000);
    } else {
      setErrorMsg('复制失败，请使用系统分享或重新下载。');
    }
  };

  const executeImportResult = async (result: ParsedImportResult) => {
    const rawIncomingFormulas = result.customFormulas || [];
    const incomingFormulas = includeCustomFormulasImport ? rawIncomingFormulas : [];
    const isFormulaOnlyFile =
      result.patients.length === 0 &&
      result.visits.length === 0 &&
      rawIncomingFormulas.length > 0;

    if (isFormulaOnlyFile && !includeCustomFormulasImport) {
      const msg =
        '当前文件仅包含自拟/导入方剂，请勾选“方剂导入与自拟方导入的 TXT / JSON 或图片文件也一起导入”后再执行导入。';
      setErrorMsg(msg);
      setImportStatus({
        phase: 'error',
        progress: 0,
        title: '导入已中止（未启用方剂导入选项）',
        detail: msg,
      });
      return;
    }

    setErrorMsg('');
    setSuccessMsg('');
    const modeLabel =
      importMode === 'replace'
        ? '覆盖替换'
        : importMode === 'skip-duplicates'
          ? '保留本机（跳过重复）'
          : '合并追加';
    setImportStatus({
      phase: 'importing',
      progress: 86,
      title: '正在写入医案与方剂数据...',
      detail: `正在创建自动安全快照并${modeLabel} ${result.patients.length} 位患者、${result.visits.length} 条医案...`,
    });
    await yieldToUi();

    try {
      let skippedDuplicates = 0;

      if (importMode === 'replace' && result.mode === 'structured' && !isFormulaOnlyFile) {
        onRestoreData(
          result.patients,
          result.visits,
          includeCustomFormulasImport ? incomingFormulas : undefined
        );
      } else if (importMode === 'skip-duplicates') {
        const existingPatientIds = new Set(patients.map((p) => p.id));
        const newPatients = result.patients.filter((p) => !existingPatientIds.has(p.id));
        skippedDuplicates += result.patients.length - newPatients.length;

        const existingVisitIds = new Set(visits.map((v) => v.id));
        const newVisits = result.visits.filter((v) => !existingVisitIds.has(v.id));
        skippedDuplicates += result.visits.length - newVisits.length;

        let mergedFormulasArg: FormulaTemplate[] | undefined = undefined;
        if (includeCustomFormulasImport) {
          const existingFormulaIds = new Set(customFormulas.map((f) => f.id));
          const newFormulas = incomingFormulas.filter((f) => !existingFormulaIds.has(f.id));
          skippedDuplicates += incomingFormulas.length - newFormulas.length;
          mergedFormulasArg = [...newFormulas, ...customFormulas];
        }

        onRestoreData([...newPatients, ...patients], [...newVisits, ...visits], mergedFormulasArg);
      } else {
        // Merge without duplicating identical IDs (update existing IDs with incoming records)
        const existingPatientIds = new Set(patients.map((p) => p.id));
        const newPatients = result.patients.filter((p) => !existingPatientIds.has(p.id));
        const updatedPatients = patients.map((p) => {
          const incoming = result.patients.find((np) => np.id === p.id);
          return incoming || p;
        });

        const existingVisitIds = new Set(visits.map((v) => v.id));
        const newVisits = result.visits.filter((v) => !existingVisitIds.has(v.id));
        const updatedVisits = visits.map((v) => {
          const incoming = result.visits.find((nv) => nv.id === v.id);
          return incoming || v;
        });

        let mergedFormulasArg: FormulaTemplate[] | undefined = undefined;
        if (includeCustomFormulasImport) {
          const existingFormulaIds = new Set(customFormulas.map((f) => f.id));
          const newFormulas = incomingFormulas.filter((f) => !existingFormulaIds.has(f.id));
          const updatedFormulas = customFormulas.map((f) => {
            const incoming = incomingFormulas.find((nf) => nf.id === f.id);
            return incoming || f;
          });
          mergedFormulasArg = [...newFormulas, ...updatedFormulas];
        }

        onRestoreData(
          [...newPatients, ...updatedPatients],
          [...newVisits, ...updatedVisits],
          mergedFormulasArg
        );
      }

      const effectiveImageCount = includeCustomFormulasImport
        ? result.imageCount
        : Math.max(0, result.imageCount - countFormulaImages(rawIncomingFormulas));

      const dupSuffix =
        importMode === 'skip-duplicates'
          ? `（已跳过 ${skippedDuplicates} 条本机已存在的重复记录）`
          : '';

      const doneMsg = includeCustomFormulasImport
        ? `成功导入 ${result.patients.length} 位患者、${result.visits.length} 条医案、${incomingFormulas.length} 首自拟/导入方剂及 ${effectiveImageCount} 张图片${dupSuffix}！`
        : `成功导入 ${result.patients.length} 位患者、${result.visits.length} 条医案及 ${effectiveImageCount} 张图片（已跳过方剂导入，保留现有方剂）${dupSuffix}！`;

      setImportStatus({
        phase: 'success',
        progress: 100,
        title: `导入成功（${result.sourceFormat}）`,
        detail: doneMsg,
      });
      setPendingBinaryResult(null);
      closeTimerRef.current = window.setTimeout(() => onClose(), 1900);
    } catch (err) {
      console.error(err);
      const errDetail = err instanceof Error ? err.message : '写入本地存储时发生异常。';
      setImportStatus({
        phase: 'error',
        progress: 0,
        title: '导入失败',
        detail: errDetail,
      });
    }
  };

  const applyImportResult = (result: ParsedImportResult) => {
    const rawIncomingFormulas = result.customFormulas || [];
    if (
      result.patients.length === 0 &&
      result.visits.length === 0 &&
      rawIncomingFormulas.length > 0 &&
      !includeCustomFormulasImport
    ) {
      const msg =
        '当前文件仅包含自拟/导入方剂，请先勾选下方“方剂导入与自拟方导入的 TXT / JSON 或图片文件也一起导入”。';
      setErrorMsg(msg);
      setImportStatus({
        phase: 'error',
        progress: 0,
        title: '导入失败（需要勾选导入方剂）',
        detail: msg,
      });
      return;
    }
    setImportStatus({
      phase: 'ready',
      progress: 78,
      title: `解析完成，等待确认导入（${result.sourceFormat}）`,
      detail: `已解析出 ${result.patients.length} 位患者、${result.visits.length} 条医案、${includeCustomFormulasImport ? rawIncomingFormulas.length : 0} 首方剂。`,
    });
    setPendingImportResult(result);
  };

  const handleImport = async () => {
    if (isImporting) return;
    setErrorMsg('');
    setSuccessMsg('');
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }

    if (pendingBinaryResult) {
      applyImportResult(pendingBinaryResult);
      return;
    }

    const text = importText.trim();
    if (!text) {
      const msg = '请先选择文件或粘贴需要导入的数据内容。';
      setErrorMsg(msg);
      setImportStatus({
        phase: 'error',
        progress: 0,
        title: '无法开始导入',
        detail: msg,
      });
      return;
    }

    try {
      setImportStatus({
        phase: 'starting',
        progress: 15,
        title: '开始导入粘贴内容...',
        detail: '正在识别数据格式与分隔结构',
      });
      await yieldToUi();

      setImportStatus({
        phase: 'parsing',
        progress: 55,
        title: '正在解析医案、方剂与图片数据...',
        detail: `正在处理 ${text.length.toLocaleString()} 字符内容`,
      });
      await yieldToUi();

      const result = parseTextImport(text, selectedFileName);
      applyImportResult(result);
    } catch (err) {
      console.error(err);
      const msg = '解析导入内容失败，请检查文件是否损坏或格式是否正确。';
      setErrorMsg(msg);
      setImportStatus({
        phase: 'error',
        progress: 0,
        title: '导入失败：文本格式解析异常',
        detail: msg,
      });
    }
  };

  const decodeTextBuffer = (buffer: ArrayBuffer): string => {
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(buffer).replace(/^\uFEFF/, '');
    } catch {
      try {
        return new TextDecoder('gb18030').decode(buffer).replace(/^\uFEFF/, '');
      } catch {
        return new TextDecoder('utf-8').decode(buffer).replace(/^\uFEFF/, '');
      }
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg('');
    setSuccessMsg('');
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }

    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setSelectedFileName(file.name);
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    const fileSizeKb = Math.max(1, Math.round(file.size / 1024));

    setImportStatus({
      phase: 'starting',
      progress: 12,
      title: `开始读取文件：${file.name}`,
      detail: `文件大小约 ${fileSizeKb.toLocaleString()} KB，正在准备解析...`,
    });
    await yieldToUi();

    if (ext === 'xlsx' || ext === 'xls' || ext === 'docx' || ext === 'zip') {
      try {
        setImportStatus({
          phase: 'reading',
          progress: 38,
          title:
            ext === 'zip'
              ? '正在读取并校验 ZIP 混合包（SQLite + Assets）...'
              : `正在读取并解压 ${ext.toUpperCase()} 文档...`,
          detail:
            ext === 'zip'
              ? '正在校验 assets/ 图片 SHA-256 指纹并解析 SQLite 病历表'
              : '正在提取工作表/段落及内嵌图片数据',
        });
        await yieldToUi();

        const parsed = await parseBinaryFileImport(file, {
          includeCustomFormulas: includeCustomFormulasImport,
          passphrase: zipImportPassphrase,
        });

        const zipVerifyText = parsed.zipVerification
          ? `（SHA-256 校验通过 ${parsed.zipVerification.verifiedAssetCount} 份媒体${
              parsed.zipVerification.corruptedAssetCount > 0
                ? `，隔离损坏 ${parsed.zipVerification.corruptedAssetCount} 份`
                : ''
            }${
              parsed.zipVerification.missingAssetCount && parsed.zipVerification.missingAssetCount > 0
                ? `，缺失引用 ${parsed.zipVerification.missingAssetCount} 份`
                : ''
            }${
              parsed.zipVerification.migratedFromVersion
                ? `，库结构 v${parsed.zipVerification.migratedFromVersion}→v2`
                : ''
            }）`
          : '';

        setImportStatus({
          phase: 'parsing',
          progress: 70,
          title: `正在校验解析结果（${parsed.sourceFormat}）...`,
          detail: `共识别 ${parsed.patients.length} 位患者、${parsed.visits.length} 条医案、${parsed.imageCount} 张图片${zipVerifyText}`,
        });
        await yieldToUi();

        setPendingBinaryResult(parsed);
        setImportText(
          `[已读取文件: ${file.name}]\n解析出 ${parsed.patients.length} 位患者、${parsed.visits.length} 条医案、${parsed.customFormulas?.length || 0} 首方剂、${parsed.imageCount} 张随附图片${zipVerifyText}。请点击下方按钮确认导入。`
        );
        setImportStatus({
          phase: 'ready',
          progress: 78,
          title: `文件解析成功：${file.name}（${parsed.sourceFormat}）`,
          detail: `已准备就绪：${parsed.patients.length} 位患者 · ${parsed.visits.length} 条医案 · ${parsed.customFormulas?.length || 0} 首方剂 · ${parsed.imageCount} 张图片${zipVerifyText}，请点击下方确认导入。`,
        });
      } catch (err) {
        console.error(err);
        const msg =
          err instanceof Error && err.message
            ? err.message
            : `读取 ${ext.toUpperCase()} 文件失败，请确认文件未损坏（若为加密 ZIP 请先在下方填写解密密码后重新选择文件）。`;
        setPendingBinaryResult(null);
        setErrorMsg(msg);
        setImportStatus({
          phase: 'error',
          progress: 0,
          title: `导入失败：无法解析 ${ext.toUpperCase()} 文件`,
          detail: msg,
        });
      }
      return;
    }

    try {
      setImportStatus({
        phase: 'reading',
        progress: 36,
        title: `正在读取并识别文件编码：${file.name}`,
        detail: '支持 UTF-8 / UTF-8 BOM / GB18030 中文编码自动识别',
      });
      await yieldToUi();

      const buffer = await file.arrayBuffer();
      const content = decodeTextBuffer(buffer);

      setImportStatus({
        phase: 'parsing',
        progress: 68,
        title: `正在解析 ${ext ? ext.toUpperCase() : '文本'} 数据结构...`,
        detail: '正在提取患者档案、就诊记录、方剂与 Base64 附图',
      });
      await yieldToUi();

      const parsed = parseTextImport(content, file.name);
      setPendingBinaryResult(parsed);
      setImportText(
        `[已读取文件: ${file.name}（${parsed.sourceFormat}）]\n解析出 ${parsed.patients.length} 位患者、${parsed.visits.length} 条医案、${parsed.customFormulas?.length || 0} 首方剂、${parsed.imageCount} 张随附图片。请点击下方按钮确认导入。`
      );
      setImportStatus({
        phase: 'ready',
        progress: 78,
        title: `文件解析成功：${file.name}（${parsed.sourceFormat}）`,
        detail: `已准备就绪：${parsed.patients.length} 位患者 · ${parsed.visits.length} 条医案 · ${parsed.customFormulas?.length || 0} 首方剂 · ${parsed.imageCount} 张图片，请点击下方确认导入。`,
      });
    } catch (err) {
      console.error(err);
      const msg = `读取 ${ext ? ext.toUpperCase() : '文本'} 文件失败，请确认编码或文件是否损坏。`;
      setPendingBinaryResult(null);
      setErrorMsg(msg);
      setImportStatus({
        phase: 'error',
        progress: 0,
        title: '导入失败：文件读取或解析异常',
        detail: msg,
      });
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-stretch justify-stretch p-0 overflow-hidden">
      <div className="bg-white rounded-none w-full h-[100dvh] max-w-none max-h-[100dvh] shadow-none overflow-hidden border-0 flex flex-col">
        {/* Modal Header */}
        <div className="bg-emerald-900 text-white px-5 sm:px-6 py-4 flex items-center justify-between flex-shrink-0">
          <div className="flex items-center space-x-2">
            <Download className="w-5 h-5 text-amber-300" />
            <h3 className="text-base sm:text-lg font-bold">数据备份与多格式含图导入导出</h3>
          </div>
          <button onClick={onClose} className="text-emerald-300 hover:text-white p-1 rounded-lg transition">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-4 sm:p-6 space-y-5 overflow-y-auto flex-1">
          <ImportProgressBanner status={importStatus} />

          {successMsg && (
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 rounded-xl text-xs sm:text-sm font-medium flex items-center space-x-2">
              <Check className="w-5 h-5 text-emerald-600 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {errorMsg && importStatus.phase !== 'error' && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-xs sm:text-sm font-medium">
              {errorMsg}
            </div>
          )}

          {/* Export Section (All 7 Formats with Images) */}
          <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-bold text-slate-800 text-sm">
                1. 多格式一键导出（文字 + 图片{includeCustomFormulasExport ? ' + 自拟/导入方剂同步打包' : ' · 仅导出患者与医案'}）
              </h4>
              <span className="inline-flex items-center text-[11px] bg-emerald-100 text-emerald-800 px-2.5 py-0.5 rounded-full font-semibold">
                <ImageIcon className="w-3 h-3 mr-1" />
                当前含 {activeExportFormulas.length} 首方剂 / {totalImagesCount} 张图片
              </span>
            </div>
            <label className="flex items-start space-x-2.5 bg-white border border-slate-200 hover:border-emerald-400 rounded-xl px-3 py-2.5 cursor-pointer transition">
              <input
                type="checkbox"
                checked={includeCustomFormulasExport}
                onChange={(e) => setIncludeCustomFormulasExport(e.target.checked)}
                className="w-4 h-4 mt-0.5 accent-emerald-700 rounded shrink-0"
              />
              <span className="text-xs text-slate-700 leading-relaxed">
                <strong className="text-slate-900">
                  方剂导入与自拟方导入的 TXT / JSON 或图片文件也一起导出备份
                </strong>
                <span className="block text-[11px] text-slate-500 mt-0.5">
                  包含看诊页/方剂库「导入方剂/自拟方」与「图片存方」入口（支持 TXT、JSON、图片/拍照与手动录入）保存的{' '}
                  <strong>{customFormulas.length}</strong> 首方剂与 <strong>{customFormulaImagesCount}</strong> 张方剂图片
                </span>
              </span>
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
              <button
                type="button"
                onClick={() => runSyncExport(() => exportToJson(patients, visits, undefined, activeExportFormulas))}
                className="bg-emerald-700 hover:bg-emerald-600 text-white py-2.5 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center space-x-1.5 shadow-sm"
              >
                <FileCode className="w-3.5 h-3.5 shrink-0" />
                <span>JSON 备份</span>
              </button>
              <button
                type="button"
                onClick={handleExportDoc}
                disabled={isExportingDoc}
                className="bg-blue-700 hover:bg-blue-600 disabled:opacity-60 text-white py-2.5 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center space-x-1.5 shadow-sm"
              >
                <FileType2 className="w-3.5 h-3.5 shrink-0" />
                <span>{isExportingDoc ? '生成中...' : 'DOC 文档'}</span>
              </button>
              <button
                type="button"
                onClick={handleExportDocx}
                disabled={isExportingDocx}
                className="bg-sky-700 hover:bg-sky-600 disabled:opacity-60 text-white py-2.5 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center space-x-1.5 shadow-sm"
              >
                <FileType2 className="w-3.5 h-3.5 shrink-0" />
                <span>{isExportingDocx ? '生成中...' : 'DOCX 文档'}</span>
              </button>
              <button
                type="button"
                onClick={() => runSyncExport(() => exportToXlsx(patients, visits, undefined, activeExportFormulas))}
                className="bg-green-700 hover:bg-green-600 text-white py-2.5 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center space-x-1.5 shadow-sm"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
                <span>XLSX 表格</span>
              </button>
              <button
                type="button"
                onClick={() => runSyncExport(() => exportToCsv(patients, visits, undefined, activeExportFormulas))}
                className="bg-amber-700 hover:bg-amber-600 text-white py-2.5 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center space-x-1.5 shadow-sm"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
                <span>CSV 表格</span>
              </button>
              <button
                type="button"
                onClick={() => runSyncExport(() => exportToMd(patients, visits, undefined, activeExportFormulas))}
                className="bg-teal-700 hover:bg-teal-600 text-white py-2.5 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center space-x-1.5 shadow-sm"
              >
                <FileText className="w-3.5 h-3.5 shrink-0" />
                <span>MD 笔记</span>
              </button>
              <button
                type="button"
                onClick={() => runSyncExport(() => exportToTxt(patients, visits, undefined, activeExportFormulas))}
                className="bg-slate-700 hover:bg-slate-600 text-white py-2.5 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center space-x-1.5 shadow-sm"
              >
                <FileText className="w-3.5 h-3.5 shrink-0" />
                <span>TXT 文本</span>
              </button>
              <button
                type="button"
                onClick={() => runSyncExport(() => exportToHtml(patients, visits, undefined, activeExportFormulas))}
                className="bg-indigo-700 hover:bg-indigo-600 text-white py-2.5 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center space-x-1.5 shadow-sm"
              >
                <Globe className="w-3.5 h-3.5 shrink-0" />
                <span>HTML 病历</span>
              </button>
              <div className="col-span-2 sm:col-span-4 bg-white border border-slate-200 rounded-xl p-2.5 space-y-2">
                <label className="flex items-center space-x-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={zipEncryptEnabled}
                    onChange={(e) => setZipEncryptEnabled(e.target.checked)}
                    className="w-4 h-4 accent-emerald-700 rounded"
                  />
                  <Lock className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  <span className="font-semibold">为导出的 ZIP 混合包开启 AES-256-GCM 密码加密（可选）</span>
                </label>
                {zipEncryptEnabled && (
                  <input
                    type="password"
                    value={zipExportPassphrase}
                    onChange={(e) => setZipExportPassphrase(e.target.value)}
                    placeholder="输入 ZIP 备份加密密码（至少 4 位，跨设备恢复时需用同密码解密）"
                    className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                )}
              </div>
              <button
                type="button"
                onClick={handleExportZipBundle}
                disabled={isExportingZip}
                className="col-span-2 sm:col-span-4 bg-emerald-900 hover:bg-emerald-800 disabled:opacity-60 text-white py-2.5 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center space-x-1.5 shadow-sm"
              >
                <Archive className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span>
                  {isExportingZip
                    ? '正在打包 SQLite (app.db) + SHA-256 媒体资产包...'
                    : zipEncryptEnabled
                      ? '加密 ZIP 混合包导出（AES-256-GCM + app.db + assets/）'
                      : 'ZIP 混合包导出（SQLite 真实库 app.db + SHA-256 去重资产 assets/）'}
                </span>
              </button>
            </div>

            {lastExported && (
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 space-y-2 mt-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-emerald-900 truncate">
                      已生成导出：{lastExported.filename}（{lastExported.sizeLabel}）
                    </p>
                    <p className="text-[11px] text-emerald-700 mt-0.5 break-all">
                      {lastExported.savedLocation
                        ? `已保存至：${lastExported.savedLocation}`
                        : '手机浏览器或App内如未自动弹出下载，可点击下方按钮保存或分享：'}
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
                    className="bg-emerald-700 hover:bg-emerald-600 text-white px-3 py-1.5 rounded-lg text-xs font-bold flex items-center space-x-1"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>系统分享 / 存到微信或WPS</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => redownloadExportedFile(lastExported)}
                    className="bg-white hover:bg-emerald-100 text-emerald-900 border border-emerald-300 px-3 py-1.5 rounded-lg text-xs font-bold flex items-center space-x-1"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>再次保存</span>
                  </button>
                  {lastExported.isText && (
                    <button
                      type="button"
                      onClick={handleCopyLastExport}
                      className="bg-white hover:bg-emerald-100 text-emerald-900 border border-emerald-300 px-3 py-1.5 rounded-lg text-xs font-bold flex items-center space-x-1"
                    >
                      {copiedFlag ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedFlag ? '已复制全文' : '复制内容'}</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {onOpenCloudSync && (
            <div className="bg-emerald-50/70 p-4 rounded-2xl border border-emerald-200 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5 min-w-0 flex-1">
                <h4 className="font-bold text-emerald-900 text-sm flex items-center space-x-1.5">
                  <Cloud className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>WebDAV / S3 云端自动同步与本机时光机快照</span>
                </h4>
                <p className="text-[11px] text-emerald-800 leading-relaxed">
                  支持坚果云、Alist、Nextcloud、MinIO、Cloudflare R2 与 AES-256-GCM 端到端加密，手机与电脑多端自动合并。
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenCloudSync();
                }}
                className="bg-emerald-800 hover:bg-emerald-700 text-white px-4 py-2 rounded-xl text-xs font-bold transition shadow-xs whitespace-nowrap shrink-0"
              >
                进入云端同步中心
              </button>
            </div>
          )}

          {/* Import Section (All Formats + Images) */}
          <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-3">
            <h4 className="font-bold text-slate-800 text-sm">
              2. 多格式导入恢复（ZIP 混合包 / JSON / TXT / MD / DOC / DOCX / XLSX / CSV / HTML）
            </h4>
            <p className="text-xs text-slate-600 leading-relaxed">
              上传以上任意格式的医案文件（或粘贴内容），系统将自动提取文字与文档内嵌的**舌苔/检查单图片**一并导入；ZIP 混合包将自动执行 SHA-256 图片校验！
            </p>

            {/* Import Mode Switch */}
            <div className="flex flex-wrap items-center gap-2 bg-white p-2 rounded-xl border border-slate-200 text-xs">
              <span className="font-semibold text-slate-600 px-1">冲突处理：</span>
              <button
                type="button"
                onClick={() => setImportMode('merge')}
                className={`px-3 py-1 rounded-lg font-bold transition ${
                  importMode === 'merge'
                    ? 'bg-emerald-700 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                合并更新（同ID覆写）
              </button>
              <button
                type="button"
                onClick={() => setImportMode('skip-duplicates')}
                className={`px-3 py-1 rounded-lg font-bold transition ${
                  importMode === 'skip-duplicates'
                    ? 'bg-sky-700 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                保留本机（跳过重复项）
              </button>
              <button
                type="button"
                onClick={() => setImportMode('replace')}
                className={`px-3 py-1 rounded-lg font-bold transition ${
                  importMode === 'replace'
                    ? 'bg-amber-600 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                覆盖恢复（替换全部）
              </button>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl px-3 py-2 flex items-center gap-2">
              <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <input
                type="password"
                value={zipImportPassphrase}
                onChange={(e) => setZipImportPassphrase(e.target.value)}
                placeholder="若导入的是加密 .enc.zip 混合包，请先在此填写解密密码（未加密留空）"
                className="w-full text-xs bg-transparent focus:outline-none text-slate-800 placeholder:text-slate-400"
              />
            </div>

            <label className="flex items-start space-x-2.5 bg-white border border-slate-200 hover:border-emerald-400 rounded-xl px-3 py-2.5 cursor-pointer transition">
              <input
                type="checkbox"
                checked={includeCustomFormulasImport}
                onChange={(e) => setIncludeCustomFormulasImport(e.target.checked)}
                className="w-4 h-4 mt-0.5 accent-emerald-700 rounded shrink-0"
              />
              <span className="text-xs text-slate-700 leading-relaxed">
                <strong className="text-slate-900">
                  方剂导入与自拟方导入的 TXT / JSON 或图片文件也一起导入
                </strong>
                <span className="block text-[11px] text-slate-500 mt-0.5">
                  导入 ZIP / JSON / TXT / MD / DOC / DOCX / XLSX / CSV / HTML 时，同时还原其中携带的「导入方剂/自拟方」与「图片存方」（支持 TXT、JSON、图片/拍照与手动录入）数据
                </span>
              </span>
            </label>

            <input
              type="file"
              accept=".zip,.json,.txt,.md,.doc,.docx,.xlsx,.xls,.csv,.tsv,.html,.htm,application/zip,application/x-zip-compressed,text/plain,text/csv,text/comma-separated-values,application/vnd.ms-excel,application/json"
              disabled={isImporting}
              onChange={handleFileUpload}
              className="w-full text-xs text-slate-500 file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-emerald-50 file:text-emerald-700 hover:file:bg-emerald-100 disabled:opacity-50 cursor-pointer"
            />
            <textarea
              value={importText}
              onChange={(e) => {
                setPendingBinaryResult(null);
                setSelectedFileName('');
                setImportStatus(IDLE_IMPORT_STATUS);
                setImportText(e.target.value);
              }}
              placeholder="或在此粘贴 JSON / TXT / Markdown / CSV / HTML 医案文本内容..."
              className="w-full h-24 bg-white border border-slate-300 rounded-xl p-2.5 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
            <ImportProgressBanner status={importStatus} showSteps={false} />
            <button
              type="button"
              onClick={handleImport}
              disabled={isImporting || (!importText.trim() && !pendingBinaryResult)}
              className="w-full bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-white py-2.5 rounded-xl text-xs font-bold transition flex items-center justify-center space-x-2 shadow-sm"
            >
              <Upload className="w-4 h-4" />
              <span>{isImporting ? '正在导入数据...' : '解析并导入医案与图片数据'}</span>
            </button>
          </div>
        </div>
      </div>

      <ConfirmModal
        isOpen={Boolean(pendingImportResult)}
        title="确认导入医案数据"
        message={
          pendingImportResult ? (
            <div className="space-y-1.5">
              <p>
                解析成功（格式：<strong className="text-emerald-800">{pendingImportResult.sourceFormat}</strong>）：
              </p>
              <p>
                • 患者：<strong>{pendingImportResult.patients.length}</strong> 位｜医案：<strong>{pendingImportResult.visits.length}</strong> 条｜方剂：
                <strong>
                  {includeCustomFormulasImport ? pendingImportResult.customFormulas?.length || 0 : 0}
                </strong>{' '}
                首{!includeCustomFormulasImport && (pendingImportResult.customFormulas?.length || 0) > 0 ? '（未勾选导入方剂，保留现有）' : ''}｜图片：
                <strong>
                  {includeCustomFormulasImport
                    ? pendingImportResult.imageCount
                    : Math.max(0, pendingImportResult.imageCount - countFormulaImages(pendingImportResult.customFormulas || []))}
                </strong>{' '}
                张
              </p>
              {pendingImportResult.zipVerification && (
                <p className="text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5">
                  SHA-256 资产校验：通过 <strong>{pendingImportResult.zipVerification.verifiedAssetCount}</strong> 个二进制媒体文件
                  {pendingImportResult.zipVerification.corruptedAssetCount > 0
                    ? `，隔离损坏 ${pendingImportResult.zipVerification.corruptedAssetCount} 个`
                    : ''}
                  {pendingImportResult.zipVerification.missingAssetCount &&
                  pendingImportResult.zipVerification.missingAssetCount > 0
                    ? `，缺失引用 ${pendingImportResult.zipVerification.missingAssetCount} 个`
                    : ''}
                  {pendingImportResult.zipVerification.migratedFromVersion
                    ? `（已将库结构从 v${pendingImportResult.zipVerification.migratedFromVersion} 自动升级至 v2）`
                    : '（全部完整无损坏）'}
                </p>
              )}
              <p>
                确认以「<strong className={importMode === 'replace' ? 'text-amber-700' : 'text-emerald-800'}>
                  {importMode === 'replace'
                    ? '覆盖替换当前全部数据'
                    : importMode === 'skip-duplicates'
                      ? '保留本机（仅追加新增，跳过重复项）'
                      : '合并追加（同ID覆写更新）'}
                </strong>」方式导入吗？
              </p>
            </div>
          ) : (
            ''
          )
        }
        confirmText="确认导入"
        variant={importMode === 'replace' ? 'danger' : 'primary'}
        onCancel={() => {
          setPendingImportResult(null);
          setImportStatus((prev) =>
            prev.phase === 'ready'
              ? {
                  phase: 'idle',
                  progress: 0,
                  title: '',
                }
              : prev
          );
        }}
        onConfirm={() => {
          if (pendingImportResult) {
            const target = pendingImportResult;
            setPendingImportResult(null);
            void executeImportResult(target);
          }
        }}
      />
    </div>
  );
};
