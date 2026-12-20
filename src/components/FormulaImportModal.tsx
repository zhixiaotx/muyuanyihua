import React, { useEffect, useRef, useState } from 'react';
import { FormulaTemplate } from '../types';
import {
  X,
  FileUp,
  Image as ImageIcon,
  Camera,
  PenLine,
  Check,
  AlertCircle,
  ZoomIn,
  Trash2,
} from 'lucide-react';
import {
  compressFormulaImageFile,
  decodeTextBuffer,
  formatCompositionText,
  normalizeFormulaTemplate,
  parseFormulaFileContent,
  parseHerbComposition,
} from '../utils/formulaImport';
import {
  IDLE_IMPORT_STATUS,
  ImportProgressBanner,
  ImportStatusState,
} from './ImportProgressBanner';

interface FormulaImportModalProps {
  onClose: () => void;
  onSaveFormulas: (formulas: FormulaTemplate[], insertIntoRx: boolean) => void;
  allowInsertToRx?: boolean;
  defaultTab?: 'file' | 'image' | 'manual';
}

const DEFAULT_CATEGORIES = ['自拟方', '经验方', '解表剂', '和解剂', '清热剂', '补益剂', '理气剂', '化痰止咳', '安神剂', '其他'];

export const FormulaImportModal: React.FC<FormulaImportModalProps> = ({
  onClose,
  onSaveFormulas,
  allowInsertToRx = true,
  defaultTab = 'file',
}) => {
  const [activeTab, setActiveTab] = useState<'file' | 'image' | 'manual'>(defaultTab);
  const [insertIntoRx, setInsertIntoRx] = useState(allowInsertToRx);
  const [errorMsg, setErrorMsg] = useState('');

  // Tab 1: TXT / JSON import
  const [pasteText, setPasteText] = useState('');
  const [fileName, setFileName] = useState('');
  const [parsedList, setParsedList] = useState<FormulaTemplate[]>([]);

  // Tab 2: Image formula import
  const [imgFormulaName, setImgFormulaName] = useState('');
  const [imgCategory, setImgCategory] = useState('自拟方');
  const [imgSource, setImgSource] = useState('图片导入');
  const [imgComposition, setImgComposition] = useState('');
  const [imgIndication, setImgIndication] = useState('');
  const [imgUsage, setImgUsage] = useState('');
  const [imgList, setImgList] = useState<string[]>([]);
  const [isCompressing, setIsCompressing] = useState(false);

  // Tab 3: Manual self-prescribed formula
  const [manualName, setManualName] = useState('');
  const [manualCategory, setManualCategory] = useState('自拟方');
  const [manualSource, setManualSource] = useState('自拟经验方');
  const [manualComposition, setManualComposition] = useState('');
  const [manualIndication, setManualIndication] = useState('');
  const [manualUsage, setManualUsage] = useState('');
  const [manualContra, setManualContra] = useState('');
  const [manualImages, setManualImages] = useState<string[]>([]);

  const [previewImg, setPreviewImg] = useState<string | null>(null);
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

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg('');
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const fileArray = Array.from(files);
    e.target.value = '';

    setImportStatus({
      phase: 'starting',
      progress: 10,
      title: `开始读取 ${fileArray.length} 个方剂文件...`,
      detail: '正在检测文件类型与中文编码格式',
    });
    await yieldToUi();

    const collected: FormulaTemplate[] = [];
    const imgFiles: File[] = [];
    const names: string[] = [];

    for (let i = 0; i < fileArray.length; i++) {
      const file = fileArray[i];
      names.push(file.name);
      if (file.type.startsWith('image/') || /\.(jpg|jpeg|png|webp|gif|bmp)$/i.test(file.name)) {
        imgFiles.push(file);
        continue;
      }
      try {
        setImportStatus({
          phase: 'reading',
          progress: 20 + Math.round(((i + 0.5) / fileArray.length) * 45),
          title: `正在读取解析方剂文件（${i + 1}/${fileArray.length}）：${file.name}`,
          detail: '正在解析方名、药味组成、主治及附图数据',
        });
        await yieldToUi();

        const buffer = await file.arrayBuffer();
        const text = decodeTextBuffer(buffer);
        const items = parseFormulaFileContent(text, file.name);
        collected.push(...items);
      } catch (err) {
        console.error(err);
        const msg = `读取文件「${file.name}」失败，请确认格式或编码。`;
        setErrorMsg(msg);
        setImportStatus({
          phase: 'error',
          progress: 0,
          title: '导入失败：方剂文件读取异常',
          detail: msg,
        });
      }
    }

    if (imgFiles.length > 0 && collected.length === 0) {
      // Redirect seamlessly to image tab when user selects image files directly
      setIsCompressing(true);
      setImportStatus({
        phase: 'reading',
        progress: 45,
        title: `正在压缩优化 ${imgFiles.length} 张方剂图片...`,
        detail: '正在进行清晰度自适应压缩以便本地安全存储',
      });
      await yieldToUi();
      const encoded = (await Promise.all(imgFiles.map(compressFormulaImageFile))).filter(Boolean);
      setIsCompressing(false);
      if (encoded.length > 0) {
        setImgList((prev) => [...prev, ...encoded]);
        if (!imgFormulaName.trim()) {
          setImgFormulaName(imgFiles[0].name.replace(/\.[^.]+$/, ''));
        }
        setActiveTab('image');
        setImportStatus({
          phase: 'ready',
          progress: 80,
          title: `图片已读取就绪（共 ${encoded.length} 张）`,
          detail: '请确认方剂名称并点击下方“保存到方剂库”完成导入。',
        });
      } else {
        setImportStatus({
          phase: 'error',
          progress: 0,
          title: '导入失败：图片处理异常',
          detail: '未能成功读取所选图片，请重新选择或更换图片格式。',
        });
      }
      return;
    }

    if (collected.length === 0) {
      const msg = '未能从所选文件中解析出有效方剂，请检查内容格式。';
      setErrorMsg(msg);
      setImportStatus({
        phase: 'error',
        progress: 0,
        title: '导入失败：未识别到有效方剂',
        detail: msg,
      });
      return;
    }

    setFileName(names.join('、'));
    setParsedList((prev) => [...prev, ...collected]);
    setImportStatus({
      phase: 'ready',
      progress: 80,
      title: `方剂文件解析完成（共识别 ${collected.length} 首）`,
      detail: '请确认下方预览列表，并点击“保存到方剂库”完成导入。',
    });
  };

  const handleParsePaste = async () => {
    setErrorMsg('');
    const trimmed = pasteText.trim();
    if (!trimmed) {
      const msg = '请先粘贴 TXT 或 JSON 格式的方剂内容。';
      setErrorMsg(msg);
      setImportStatus({
        phase: 'error',
        progress: 0,
        title: '无法解析',
        detail: msg,
      });
      return;
    }

    setImportStatus({
      phase: 'parsing',
      progress: 55,
      title: '正在解析粘贴的方剂文本...',
      detail: '正在识别 JSON 或 TXT 段落结构与药味剂量',
    });
    await yieldToUi();

    const items = parseFormulaFileContent(trimmed, '粘贴方剂');
    if (items.length === 0) {
      const msg = '未能解析出方剂内容，请检查文本或 JSON 格式。';
      setErrorMsg(msg);
      setImportStatus({
        phase: 'error',
        progress: 0,
        title: '导入失败：方剂文本格式无法识别',
        detail: msg,
      });
      return;
    }
    setParsedList((prev) => [...prev, ...items]);
    setPasteText('');
    setImportStatus({
      phase: 'ready',
      progress: 80,
      title: `文本解析成功（新增 ${items.length} 首待导入方剂）`,
      detail: '请确认预览后点击右下角“保存到方剂库”。',
    });
  };

  const handleUploadImages = async (
    e: React.ChangeEvent<HTMLInputElement>,
    setter: React.Dispatch<React.SetStateAction<string[]>>,
    autoFillName?: boolean
  ) => {
    setErrorMsg('');
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const list = Array.from(files);
    e.target.value = '';
    setIsCompressing(true);
    setImportStatus({
      phase: 'reading',
      progress: 45,
      title: `正在处理并压缩 ${list.length} 张方剂图片...`,
      detail: '正在优化分辨率与文件体积，确保快速加载',
    });
    await yieldToUi();

    const encoded = (await Promise.all(list.map(compressFormulaImageFile))).filter(Boolean);
    setIsCompressing(false);
    if (encoded.length > 0) {
      setter((prev) => [...prev, ...encoded]);
      if (autoFillName && !imgFormulaName.trim()) {
        setImgFormulaName(list[0].name.replace(/\.[^.]+$/, ''));
      }
      setImportStatus({
        phase: 'ready',
        progress: 80,
        title: `图片压缩就绪（成功加载 ${encoded.length} 张）`,
        detail: '点击下方“保存到方剂库”即可写入本地数据库。',
      });
    } else {
      setImportStatus({
        phase: 'error',
        progress: 0,
        title: '图片加载失败',
        detail: '未能读取所选图片文件，请重试。',
      });
    }
  };

  const handleConfirmSave = async () => {
    if (isImporting) return;
    setErrorMsg('');
    let targetFormulas: FormulaTemplate[] = [];

    if (activeTab === 'file') {
      if (parsedList.length === 0) {
        const msg = '请先选择 TXT / JSON 文件或点击“解析文本”。';
        setErrorMsg(msg);
        setImportStatus({ phase: 'error', progress: 0, title: '无法开始导入', detail: msg });
        return;
      }
      targetFormulas = parsedList;
    } else if (activeTab === 'image') {
      if (imgList.length === 0) {
        const msg = '请至少上传或拍摄一张方剂/处方图片。';
        setErrorMsg(msg);
        setImportStatus({ phase: 'error', progress: 0, title: '无法开始导入', detail: msg });
        return;
      }
      targetFormulas = [
        normalizeFormulaTemplate({
          name: imgFormulaName.trim() || `图片自拟方_${new Date().toLocaleDateString()}`,
          category: imgCategory.trim() || '自拟方',
          source: imgSource.trim() || '图片导入',
          composition: parseHerbComposition(imgComposition),
          indication: imgIndication.trim(),
          usage: imgUsage.trim(),
          images: imgList,
          isCustom: true,
        }),
      ];
    } else {
      // manual tab
      if (!manualName.trim()) {
        const msg = '请输入自拟方名称。';
        setErrorMsg(msg);
        setImportStatus({ phase: 'error', progress: 0, title: '无法开始导入', detail: msg });
        return;
      }
      if (!manualComposition.trim() && !manualIndication.trim() && manualImages.length === 0) {
        const msg = '请至少填写药味组成、主治说明或上传一张方剂图片。';
        setErrorMsg(msg);
        setImportStatus({ phase: 'error', progress: 0, title: '无法开始导入', detail: msg });
        return;
      }
      targetFormulas = [
        normalizeFormulaTemplate({
          name: manualName.trim(),
          category: manualCategory.trim() || '自拟方',
          source: manualSource.trim() || '自拟经验方',
          composition: parseHerbComposition(manualComposition),
          indication: manualIndication.trim(),
          usage: manualUsage.trim(),
          contraindication: manualContra.trim(),
          images: manualImages,
          isCustom: true,
        }),
      ];
    }

    try {
      setImportStatus({
        phase: 'importing',
        progress: 90,
        title: `正在导入 ${targetFormulas.length} 首方剂到本地参考库...`,
        detail: insertIntoRx
          ? '正在持久化到 IndexedDB 并同步填入当前处方栏'
          : '正在持久化到 IndexedDB 本地数据库',
      });
      await yieldToUi();

      onSaveFormulas(targetFormulas, insertIntoRx);

      const imgTotal = targetFormulas.reduce((acc, f) => acc + (f.images?.length || 0), 0);
      setImportStatus({
        phase: 'success',
        progress: 100,
        title: '方剂导入成功',
        detail: `已成功导入 ${targetFormulas.length} 首方剂${imgTotal > 0 ? `及 ${imgTotal} 张方剂图片` : ''}！`,
      });
      closeTimerRef.current = window.setTimeout(() => onClose(), 1100);
    } catch (err) {
      console.error(err);
      const errDetail = err instanceof Error ? err.message : '保存方剂数据时出现异常。';
      setErrorMsg(errDetail);
      setImportStatus({
        phase: 'error',
        progress: 0,
        title: '方剂导入失败',
        detail: errDetail,
      });
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl sm:rounded-3xl max-w-2xl w-full shadow-2xl overflow-hidden border border-slate-100 max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="bg-emerald-900 text-white px-4 sm:px-6 py-3.5 sm:py-4 flex items-center justify-between flex-shrink-0 gap-2">
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-bold truncate">导入方剂 / 自拟方</h3>
            <p className="text-[11px] text-emerald-200 truncate">
              保存后自动收入「经典方剂参考库」，并随多格式导出与云端同步一并备份
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭导入方剂窗口"
            className="text-emerald-300 hover:text-white p-1.5 rounded-lg transition shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="px-4 sm:px-6 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap gap-1.5 flex-shrink-0">
          <button
            type="button"
            onClick={() => { setErrorMsg(''); setActiveTab('file'); }}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition border ${
              activeTab === 'file'
                ? 'bg-emerald-800 text-white border-emerald-800 shadow-xs'
                : 'bg-white text-slate-600 border-slate-200 hover:border-emerald-400'
            }`}
          >
            <FileUp className="w-3.5 h-3.5" />
            <span>TXT / JSON 导入</span>
          </button>
          <button
            type="button"
            onClick={() => { setErrorMsg(''); setActiveTab('image'); }}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition border ${
              activeTab === 'image'
                ? 'bg-emerald-800 text-white border-emerald-800 shadow-xs'
                : 'bg-white text-slate-600 border-slate-200 hover:border-emerald-400'
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5" />
            <span>图片 / 拍照存方</span>
          </button>
          <button
            type="button"
            onClick={() => { setErrorMsg(''); setActiveTab('manual'); }}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition border ${
              activeTab === 'manual'
                ? 'bg-emerald-800 text-white border-emerald-800 shadow-xs'
                : 'bg-white text-slate-600 border-slate-200 hover:border-emerald-400'
            }`}
          >
            <PenLine className="w-3.5 h-3.5" />
            <span>手动自拟方</span>
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-4">
          <ImportProgressBanner status={importStatus} />

          {errorMsg && importStatus.phase !== 'error' && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-3.5 py-2.5 rounded-xl text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {activeTab === 'file' && (
            <div className="space-y-4">
              <div className="bg-slate-50 border border-dashed border-emerald-300 rounded-2xl p-4 space-y-2.5">
                <p className="text-xs font-bold text-emerald-900">
                  选择 TXT / JSON（或直接选择图片文件），支持多选与 UTF-8 / GB18030 中文编码自动识别
                </p>
                <input
                  type="file"
                  accept=".txt,.json,image/*,text/plain,application/json"
                  multiple
                  onChange={handleFileChange}
                  className="w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-emerald-700 file:text-white hover:file:bg-emerald-600 cursor-pointer"
                />
                {fileName && (
                  <p className="text-[11px] text-emerald-700 truncate">已加载：{fileName}</p>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-700 block">
                  或者直接粘贴 TXT / JSON 方剂文本
                </label>
                <textarea
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                  rows={4}
                  placeholder={`示例 TXT：\n【方名】温胆汤加减（化痰止咳 · 自拟方）\n【组成】法半夏 9g，陈皮 9g，茯苓 15g，枳实 9g，竹茹 9g，炙甘草 6g\n【主治】痰热内扰，失眠多梦，口苦心烦。\n【用法】每日1剂，水煎分早晚温服。`}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-3 text-xs font-mono leading-relaxed focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                <button
                  type="button"
                  disabled={isImporting}
                  onClick={() => void handleParsePaste()}
                  className="px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-white text-xs font-bold transition"
                >
                  解析上方文本加入待导入列表
                </button>
              </div>

              {parsedList.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800">
                      待导入方剂预览（共 {parsedList.length} 首）
                    </span>
                    <button
                      type="button"
                      onClick={() => { setParsedList([]); setFileName(''); }}
                      className="text-[11px] text-red-600 hover:underline"
                    >
                      清空列表
                    </button>
                  </div>
                  <div className="max-h-56 overflow-y-auto space-y-2 pr-1">
                    {parsedList.map((f, idx) => (
                      <div
                        key={f.id}
                        className="bg-emerald-50/60 border border-emerald-200 rounded-xl p-3 text-xs space-y-1 relative"
                      >
                        <button
                          type="button"
                          onClick={() => setParsedList((prev) => prev.filter((_, i) => i !== idx))}
                          className="absolute top-2 right-2 text-slate-400 hover:text-red-600 p-1"
                          aria-label="移除此方剂"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                        <div className="flex flex-wrap items-center gap-1.5 pr-6">
                          <span className="font-bold text-emerald-950">{f.name}</span>
                          <span className="text-[10px] bg-white text-emerald-800 border border-emerald-200 px-1.5 py-0.5 rounded">
                            {f.category}
                          </span>
                          <span className="text-[10px] bg-white text-slate-600 border border-slate-200 px-1.5 py-0.5 rounded">
                            {f.source}
                          </span>
                          {f.images && f.images.length > 0 && (
                            <span className="text-[10px] bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded">
                              含 {f.images.length} 张图
                            </span>
                          )}
                        </div>
                        {f.composition.length > 0 && (
                          <p className="text-[11px] text-slate-700 truncate">
                            组成：{formatCompositionText(f.composition)}
                          </p>
                        )}
                        {f.indication && (
                          <p className="text-[11px] text-slate-500 line-clamp-2">
                            主治：{f.indication}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'image' && (
            <div className="space-y-4">
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-700">
                    方剂 / 手写处方图片（已导入 {imgList.length} 张）
                  </span>
                  <div className="flex flex-wrap gap-2">
                    <label className="cursor-pointer bg-emerald-700 hover:bg-emerald-600 text-white px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 shadow-xs">
                      <ImageIcon className="w-3.5 h-3.5" />
                      <span>选择图片</span>
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        onChange={(e) => handleUploadImages(e, setImgList, true)}
                        className="hidden"
                      />
                    </label>
                    <label className="cursor-pointer bg-amber-600 hover:bg-amber-500 text-white px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 shadow-xs">
                      <Camera className="w-3.5 h-3.5" />
                      <span>拍照存方</span>
                      <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        multiple
                        onChange={(e) => handleUploadImages(e, setImgList, true)}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>

                {isCompressing && (
                  <p className="text-[11px] text-emerald-700">正在优化压缩图片尺寸...</p>
                )}

                {imgList.length > 0 && (
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                    {imgList.map((src, idx) => (
                      <div
                        key={idx}
                        onClick={() => setPreviewImg(src)}
                        className="relative aspect-square rounded-xl overflow-hidden border border-slate-200 bg-white cursor-zoom-in group"
                      >
                        <img src={src} alt={`方剂图 ${idx + 1}`} className="w-full h-full object-cover" />
                        <div className="absolute inset-0 bg-black/25 opacity-0 group-hover:opacity-100 transition flex items-center justify-center pointer-events-none">
                          <ZoomIn className="w-4 h-4 text-white" />
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setImgList((prev) => prev.filter((_, i) => i !== idx));
                          }}
                          className="absolute top-1 right-1 bg-red-600 text-white p-1 rounded-full shadow"
                          aria-label="删除图片"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="sm:col-span-2">
                  <label className="font-bold text-slate-700 block mb-1">方剂名称 *</label>
                  <input
                    type="text"
                    value={imgFormulaName}
                    onChange={(e) => setImgFormulaName(e.target.value)}
                    placeholder="例如：师门调胃自拟方 / 失眠效方"
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">分类</label>
                  <input
                    type="text"
                    list="formula-cat-options"
                    value={imgCategory}
                    onChange={(e) => setImgCategory(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">来源说明</label>
                  <input
                    type="text"
                    value={imgSource}
                    onChange={(e) => setImgSource(e.target.value)}
                    placeholder="如：图片导入、某名医验方"
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="font-bold text-slate-700 block mb-1">药味组成（选填，方便搜索与代入）</label>
                  <input
                    type="text"
                    value={imgComposition}
                    onChange={(e) => setImgComposition(e.target.value)}
                    placeholder="例如：黄芪 15g，党参 12g，白术 10g，甘草 6g"
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="font-bold text-slate-700 block mb-1">主治 / 备注说明（选填）</label>
                  <textarea
                    value={imgIndication}
                    onChange={(e) => setImgIndication(e.target.value)}
                    rows={2}
                    placeholder="可填写主治病证、临证加减要点..."
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="font-bold text-slate-700 block mb-1">煎服用法（选填）</label>
                  <input
                    type="text"
                    value={imgUsage}
                    onChange={(e) => setImgUsage(e.target.value)}
                    placeholder="例如：水煎服，每日1剂，分早晚温服"
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>
            </div>
          )}

          {activeTab === 'manual' && (
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="font-bold text-slate-700 block mb-1">自拟方名称 *</label>
                  <input
                    type="text"
                    value={manualName}
                    onChange={(e) => setManualName(e.target.value)}
                    placeholder="例如：疏肝和胃汤（自拟）"
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">分类</label>
                  <input
                    type="text"
                    list="formula-cat-options"
                    value={manualCategory}
                    onChange={(e) => setManualCategory(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">来源说明</label>
                  <input
                    type="text"
                    value={manualSource}
                    onChange={(e) => setManualSource(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">组成与剂量</label>
                <textarea
                  value={manualComposition}
                  onChange={(e) => setManualComposition(e.target.value)}
                  rows={2}
                  placeholder="例如：柴胡 10g，白芍 12g，枳壳 10g，炙甘草 6g，香附 10g"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div>
                <label className="font-bold text-slate-700 block mb-1">主治与方解</label>
                <textarea
                  value={manualIndication}
                  onChange={(e) => setManualIndication(e.target.value)}
                  rows={2}
                  placeholder="填写适应症、证候要点..."
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">煎服用法</label>
                  <input
                    type="text"
                    value={manualUsage}
                    onChange={(e) => setManualUsage(e.target.value)}
                    placeholder="水煎服，每日1剂"
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">使用禁忌（选填）</label>
                  <input
                    type="text"
                    value={manualContra}
                    onChange={(e) => setManualContra(e.target.value)}
                    placeholder="如：孕妇慎用、忌生冷"
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-slate-700">随附方剂图片（选填，已选 {manualImages.length} 张）</span>
                  <label className="cursor-pointer bg-white hover:bg-emerald-50 text-emerald-800 border border-emerald-300 px-2.5 py-1 rounded-lg font-bold">
                    <span>上传图片</span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={(e) => handleUploadImages(e, setManualImages)}
                      className="hidden"
                    />
                  </label>
                </div>
                {manualImages.length > 0 && (
                  <div className="grid grid-cols-4 gap-2">
                    {manualImages.map((src, idx) => (
                      <div key={idx} className="relative aspect-square rounded-lg overflow-hidden border border-slate-200">
                        <img src={src} alt={`附图 ${idx + 1}`} className="w-full h-full object-cover" />
                        <button
                          type="button"
                          onClick={() => setManualImages((prev) => prev.filter((_, i) => i !== idx))}
                          className="absolute top-1 right-1 bg-red-600 text-white p-0.5 rounded-full"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          <datalist id="formula-cat-options">
            {DEFAULT_CATEGORIES.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 flex-shrink-0">
          {allowInsertToRx ? (
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={insertIntoRx}
                onChange={(e) => setInsertIntoRx(e.target.checked)}
                className="w-4 h-4 accent-emerald-700 rounded"
              />
              <span>保存后同时插入当前处方栏</span>
            </label>
          ) : (
            <span className="text-[11px] text-slate-500">保存后立即在经典方剂参考库中显示</span>
          )}
          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-100 transition"
            >
              取消
            </button>
            <button
              type="button"
              disabled={isImporting}
              onClick={() => void handleConfirmSave()}
              className="px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-600 disabled:opacity-60 text-white text-xs font-bold shadow-sm flex items-center gap-1.5 transition"
            >
              <Check className="w-4 h-4" />
              <span>{isImporting ? '正在导入保存...' : '保存到方剂库'}</span>
            </button>
          </div>
        </div>
      </div>

      {previewImg && (
        <div
          className="fixed inset-0 z-[60] bg-black/85 flex items-center justify-center p-4"
          onClick={() => setPreviewImg(null)}
        >
          <img
            src={previewImg}
            alt="放大预览方剂图片"
            className="max-w-full max-h-[85vh] rounded-2xl object-contain shadow-2xl"
          />
        </div>
      )}
    </div>
  );
};
