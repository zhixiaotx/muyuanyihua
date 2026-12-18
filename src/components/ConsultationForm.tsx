import React, { useState } from 'react';
import { Patient, VisitRecord, FormulaTemplate } from '../types';
import {
  Stethoscope,
  Sparkles,
  ArrowLeft,
  Check,
  AlertCircle,
  Camera,
  Image as ImageIcon,
  X,
  UserPlus,
  FileText,
  ZoomIn,
} from 'lucide-react';
import { NewPatientModal } from './NewPatientModal';
import { ConfirmModal } from './ConfirmModal';
import { FormulaLibraryModal } from './FormulaLibraryModal';
import { loadAiProfiles, loadActiveAiProfileId } from '../utils/aiApiConfig';
import {
  getVisitExamSummaryText,
  getVisitPrescriptionSummaryText,
  normalizeVisitRecord,
} from '../utils/exportImport';

interface ConsultationFormProps {
  patients: Patient[];
  selectedPatientId?: string;
  editingVisit?: VisitRecord | null;
  onAddPatient?: (patient: Patient) => void;
  onSaveVisit: (visit: VisitRecord) => void;
  onCancel: () => void;
  formulas: FormulaTemplate[];
}

const buildInitialExamText = (visit?: VisitRecord | null): string => {
  if (!visit) return '';
  return getVisitExamSummaryText(normalizeVisitRecord(visit));
};

const buildInitialPrescriptionText = (visit?: VisitRecord | null): string => {
  if (!visit) return '';
  return getVisitPrescriptionSummaryText(normalizeVisitRecord(visit));
};

const formatNowDateTime = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(
    now.getMinutes()
  ).padStart(2, '0')}`;
};

const SAMPLE_CONSULTATION_TEMPLATES = [
  {
    examText:
      '发热微恶寒3日，伴右侧胁肋隐胀、口苦咽干、纳谷不馨，颈项及肩背轻微酸紧。\n舌淡红、苔薄白微黄，脉浮弦。\n辨证：太阳少阳并病，营卫不和，枢机不利。',
    prescriptionText:
      '柴胡桂枝汤加减（5剂）\n柴胡 12g，黄芩 9g，法半夏 9g，党参 9g，桂枝 9g，白芍 9g，生姜 3片，大枣 4枚，炙甘草 6g\n用法：每日1剂，分早晚两次温服；服后可饮热稀粥助微汗，注意避风寒及生冷油腻。',
  },
  {
    examText:
      '胃脘痞满堵闷两月余，进食后加重，偶见反酸嗳气、心下嘈杂，大便偏溏、日行2~3次。\n舌淡红、苔薄黄腻，脉弦滑。\n辨证：中焦脾胃虚弱，寒热错杂，气机升降失司。',
    prescriptionText:
      '半夏泻心汤化裁（7剂）\n法半夏 12g，黄芩 9g，黄连 4g，干姜 6g，党参 12g，炒白术 12g，焦山楂 10g，大枣 4枚，炙甘草 6g\n用法：每日1剂，饭后温服；忌辛辣生冷及浓茶咖啡，三餐宜定时定量、细嚼慢咽。',
  },
  {
    examText:
      '入睡困难、夜寐易醒多梦半年余，醒后难复入睡，伴心悸烦躁、神疲乏力及偶发耳鸣。\n舌偏红、少苔，脉细数略弦。\n辨证：肝血不足，虚热内扰，心神失养。',
    prescriptionText:
      '酸枣仁汤合桂枝甘草龙骨牡蛎汤（7剂）\n炒酸枣仁 24g（捣），知母 9g，茯苓 15g，川芎 6g，桂枝 9g，炙甘草 6g，煅龙骨 20g（先煎），煅牡蛎 20g（先煎），合欢皮 12g\n用法：每日1剂，午后及睡前1小时各温服1次；晚间宜静心避燥，减少电子屏幕刺激。',
  },
];

export const ConsultationForm: React.FC<ConsultationFormProps> = ({
  patients,
  selectedPatientId,
  editingVisit,
  onAddPatient,
  onSaveVisit,
  onCancel,
  formulas,
}) => {
  const [patientId, setPatientId] = useState(
    editingVisit?.patientId || selectedPatientId || patients[0]?.id || ''
  );
  const [isQuickAddPatientOpen, setIsQuickAddPatientOpen] = useState(false);
  const [visitType, setVisitType] = useState<'初诊' | '复诊'>(
    editingVisit?.visitType || '复诊'
  );
  const [visitDate, setVisitDate] = useState(
    () => editingVisit?.date || formatNowDateTime()
  );

  // 2 unified Text + Image sections
  const [examText, setExamText] = useState(() => buildInitialExamText(editingVisit));
  const [examImages, setExamImages] = useState<string[]>(() => {
    if (editingVisit?.sectionImages) {
      return Array.from(
        new Set([
          ...(editingVisit.sectionImages.exam || []),
          ...(editingVisit.sectionImages.diagnosis || []),
        ])
      );
    }
    return editingVisit?.images || [];
  });

  const [prescriptionText, setPrescriptionText] = useState(() =>
    buildInitialPrescriptionText(editingVisit)
  );
  const [prescriptionImages, setPrescriptionImages] = useState<string[]>(
    () => editingVisit?.sectionImages?.prescription || []
  );

  // AI loading & validation state
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [formError, setFormError] = useState('');
  const [sampleIndex, setSampleIndex] = useState(0);
  const [previewModalImage, setPreviewModalImage] = useState<string | null>(null);
  const [isFormulaPickerOpen, setIsFormulaPickerOpen] = useState(false);
  const [pendingImageDelete, setPendingImageDelete] = useState<{
    index: number;
    imgSrc: string;
    setter: React.Dispatch<React.SetStateAction<string[]>>;
  } | null>(null);

  const currentPatient = patients.find((p) => p.id === patientId);

  const compressImageFile = (file: File): Promise<string> =>
    new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = (event) => {
        const rawDataUrl = event.target?.result as string;
        if (!rawDataUrl) {
          resolve('');
          return;
        }
        const img = new Image();
        img.onload = () => {
          const maxDim = 1400;
          const w = img.naturalWidth || maxDim;
          const h = img.naturalHeight || maxDim;
          if (w <= maxDim && h <= maxDim && file.size <= 350 * 1024) {
            resolve(rawDataUrl);
            return;
          }
          const ratio = Math.min(maxDim / w, maxDim / h, 1);
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(w * ratio));
          canvas.height = Math.max(1, Math.round(h * ratio));
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(rawDataUrl);
            return;
          }
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          try {
            resolve(canvas.toDataURL('image/jpeg', 0.82));
          } catch {
            resolve(rawDataUrl);
          }
        };
        img.onerror = () => resolve(rawDataUrl);
        img.src = rawDataUrl;
      };
      reader.onerror = () => resolve('');
      reader.readAsDataURL(file);
    });

  const handleSectionImageUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    setter: React.Dispatch<React.SetStateAction<string[]>>
  ) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const fileList = Array.from(files);
    e.target.value = '';
    const encoded = (await Promise.all(fileList.map(compressImageFile))).filter(Boolean);
    if (encoded.length > 0) {
      setter((prev) => [...prev, ...encoded]);
    }
  };

  const handleRemoveSectionImage = (
    index: number,
    setter: React.Dispatch<React.SetStateAction<string[]>>
  ) => {
    setter((prev) => prev.filter((_, i) => i !== index));
  };

  const handleFillSampleTemplate = () => {
    setFormError('');
    const template = SAMPLE_CONSULTATION_TEMPLATES[sampleIndex];
    setExamText(template.examText);
    setPrescriptionText(template.prescriptionText);
    setSampleIndex((prev) => (prev + 1) % SAMPLE_CONSULTATION_TEMPLATES.length);
  };

  const handleInsertFormulaText = (f: FormulaTemplate) => {
    const herbsLine = f.composition
      .map((h) => `${h.name} ${h.dosage}${h.note ? `(${h.note})` : ''}`)
      .join('，');
    const block = `${f.name}（7剂）\n${herbsLine}`;
    setPrescriptionText((prev) => (prev.trim() ? `${prev.trim()}\n\n${block}` : block));
  };

  const handleAiAnalyze = async () => {
    setIsAiLoading(true);
    setFormError('');
    try {
      const profiles = loadAiProfiles();
      const activeId = loadActiveAiProfileId();
      const activeProfile = profiles.find((p) => p.id === activeId) || profiles[0];

      const res = await fetch('/api/ai/analyze-case', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          patientInfo: currentPatient,
          visitRecord: {
            date: visitDate,
            visitType,
            wangZhen: { complexion: '', spirit: '', tongueBody: '', tongueCoat: '' },
            wenZhen: { voice: '', breath: '' },
            wenZhenInquiry: {
              chiefComplaint: '',
              presentIllness: examText,
              coldHeat: '',
              sweat: '',
              headBody: '',
              dietDigest: '',
              sleep: '',
              stoolsUrine: '',
            },
            qieZhen: { pulse: '' },
            prescriptionText,
          },
          apiConfig: activeProfile,
        }),
      });

      const data = await res.json();
      if (data.success && data.analysis) {
        setExamText((prev) =>
          prev.trim()
            ? `${prev.trim()}\n\n【AI 智能辨证分析 (${activeProfile.name})】\n${data.analysis}`
            : `【AI 智能辨证分析 (${activeProfile.name})】\n${data.analysis}`
        );
      } else {
        setFormError(data.error || 'AI 智能辨证分析失败。');
      }
    } catch (err: any) {
      console.error(err);
      setFormError('AI 智能辨证调用失败，请检查网络或 API Key 设置。');
    } finally {
      setIsAiLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!currentPatient) {
      setFormError('请先选择或添加一位患者后再保存。');
      return;
    }

    const allImages = [...examImages, ...prescriptionImages];
    if (!examText.trim() && !prescriptionText.trim() && allImages.length === 0) {
      setFormError('请至少输入一段文字或导入一张图片后再保存。');
      return;
    }

    const dateStr = visitDate.trim() || editingVisit?.date || formatNowDateTime();

    const visit: VisitRecord = normalizeVisitRecord({
      id: editingVisit?.id || 'v-' + Date.now(),
      patientId: currentPatient.id,
      patientName: currentPatient.name,
      date: dateStr,
      visitType,
      createdAt: editingVisit?.createdAt,
      wangZhen: {
        complexion: '',
        spirit: '',
        tongueBody: '',
        tongueCoat: '',
      },
      wenZhen: {
        voice: '',
        breath: '',
      },
      wenZhenInquiry: {
        chiefComplaint: '',
        presentIllness: examText.trim(),
        coldHeat: '',
        sweat: '',
        headBody: '',
        dietDigest: '',
        sleep: '',
        stoolsUrine: '',
      },
      qieZhen: {
        pulse: '',
      },
      diagnosis: '',
      syndrome: '',
      pathogenesis: '',
      formulaName: '',
      herbs: [],
      dosesCount: 0,
      usage: '',
      advice: '',
      images: allImages,
      sectionImages: {
        exam: examImages,
        prescription: prescriptionImages,
      },
      customContent: prescriptionText.trim(),
    });

    onSaveVisit(visit);
  };

  const renderImageImporter = (
    sectionImages: string[],
    setter: React.Dispatch<React.SetStateAction<string[]>>,
    hint: string
  ) => (
    <div className="bg-slate-50 p-3 sm:p-4 rounded-xl border border-slate-200 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center space-x-2 min-w-0">
          <ImageIcon className="w-4 h-4 text-emerald-700 shrink-0" />
          <span className="text-xs font-bold text-slate-700">
            {hint}（已导入 {sectionImages.length} 张）
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="cursor-pointer bg-emerald-700 hover:bg-emerald-600 text-white px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center space-x-1 shadow-xs">
            <ImageIcon className="w-3.5 h-3.5 shrink-0" />
            <span>导入多张图片</span>
            <input
              type="file"
              accept="image/*"
              multiple
              onChange={(e) => handleSectionImageUpload(e, setter)}
              className="hidden"
            />
          </label>
          <label className="cursor-pointer bg-amber-600 hover:bg-amber-500 text-white px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center space-x-1 shadow-xs">
            <Camera className="w-3.5 h-3.5 shrink-0" />
            <span>拍照 / 连拍上传</span>
            <input
              type="file"
              accept="image/*"
              capture="environment"
              multiple
              onChange={(e) => handleSectionImageUpload(e, setter)}
              className="hidden"
            />
          </label>
        </div>
      </div>

      {sectionImages.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
          {sectionImages.map((img, idx) => (
            <div
              key={idx}
              onClick={() => setPreviewModalImage(img)}
              className="relative group rounded-xl overflow-hidden border border-slate-200 bg-white shadow-xs aspect-square cursor-zoom-in"
              title="点击放大查看图片"
            >
              <img
                src={img}
                alt={`导入图片 ${idx + 1}`}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
              />
              <div className="absolute inset-0 bg-black/25 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center pointer-events-none">
                <div className="bg-black/60 text-white p-1.5 rounded-full flex items-center justify-center shadow">
                  <ZoomIn className="w-4 h-4" />
                </div>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setPendingImageDelete({ index: idx, imgSrc: img, setter });
                }}
                className="absolute top-1.5 right-1.5 bg-red-600 hover:bg-red-700 text-white p-1 rounded-full shadow transition opacity-90 sm:opacity-80 sm:group-hover:opacity-100 z-10"
                title="删除此图片"
                aria-label="删除此图片"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <div className="max-w-5xl mx-auto px-2.5 sm:px-4 py-3 sm:py-6 w-full max-w-full overflow-x-hidden">
      {/* Top Bar */}
      <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
        <button
          type="button"
          onClick={onCancel}
          className="flex items-center space-x-1 text-slate-600 hover:text-slate-900 bg-white px-3 py-2 rounded-xl border border-slate-200 text-sm font-medium transition shadow-sm"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>返回患者列表</span>
        </button>

        <div className="flex items-center space-x-2">
          <button
            type="button"
            onClick={handleFillSampleTemplate}
            title="点击可依次切换填入 3 组常见经方临床医案样例"
            className="flex items-center space-x-1.5 bg-slate-800 hover:bg-slate-700 text-white px-3.5 py-2 rounded-xl text-xs font-bold transition shadow-sm"
          >
            <span>✨ 填入样例</span>
          </button>
          <button
            type="button"
            onClick={handleAiAnalyze}
            disabled={isAiLoading}
            className="flex items-center space-x-1.5 bg-gradient-to-r from-amber-600 to-amber-700 hover:from-amber-500 hover:to-amber-600 text-white px-4 py-2 rounded-xl text-sm font-semibold transition shadow-md disabled:opacity-50"
          >
            <Sparkles className="w-4 h-4" />
            <span>{isAiLoading ? 'AI 正在辨证分析...' : 'AI 辅助辨证参考'}</span>
          </button>
        </div>
      </div>

      {formError && (
        <div className="mb-4 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm flex items-center space-x-2">
          <AlertCircle className="w-5 h-5 text-red-500 flex-shrink-0" />
          <span>{formError}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* 1. Patient Header Card */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-slate-900 flex flex-wrap items-center gap-2">
                <span>{editingVisit ? '修改患者图文医案' : '书写患者图文看诊资料'}</span>
                <span className="text-xs bg-emerald-100 text-emerald-800 px-2.5 py-0.5 rounded-full font-medium">
                  自由文字 + 本地图片
                </span>
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                支持在各板块直接输入文字与拍照/导入图片，自动保存至本地。
              </p>
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 w-full sm:w-auto">
              <div className="w-full sm:w-auto min-w-0">
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  选择患者（可直接添加新患者）
                </label>
                <div className="flex items-center gap-2">
                  <select
                    value={patientId}
                    onChange={(e) => {
                      if (e.target.value === '__ADD_NEW__') {
                        setIsQuickAddPatientOpen(true);
                        return;
                      }
                      setPatientId(e.target.value);
                    }}
                    className="flex-1 min-w-0 sm:w-auto bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    {patients.length === 0 && <option value="">暂无患者，请先添加</option>}
                    {patients.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.gender}, {p.age}岁, 电话: {p.phone || '无'})
                      </option>
                    ))}
                    <option value="__ADD_NEW__">+ 添加新患者信息...</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => setIsQuickAddPatientOpen(true)}
                    className="shrink-0 bg-emerald-700 hover:bg-emerald-600 text-white px-3 py-2 rounded-xl text-xs font-bold transition flex items-center space-x-1 shadow-sm"
                    title="直接新建并录入患者信息"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>添加患者</span>
                  </button>
                </div>
              </div>
              <div className="w-full sm:w-auto">
                <label className="block text-xs font-semibold text-slate-600 mb-1">就诊时间</label>
                <input
                  type="text"
                  value={visitDate}
                  onChange={(e) => setVisitDate(e.target.value)}
                  placeholder="YYYY-MM-DD HH:mm"
                  className="w-full sm:w-40 bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div className="w-full sm:w-auto">
                <label className="block text-xs font-semibold text-slate-600 mb-1">就诊类型</label>
                <div className="flex bg-slate-100 p-1 rounded-xl w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={() => setVisitType('初诊')}
                    className={`flex-1 sm:flex-none px-4 py-1.5 rounded-lg text-xs font-bold transition ${
                      visitType === '初诊'
                        ? 'bg-emerald-700 text-white shadow'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    初诊
                  </button>
                  <button
                    type="button"
                    onClick={() => setVisitType('复诊')}
                    className={`flex-1 sm:flex-none px-4 py-1.5 rounded-lg text-xs font-bold transition ${
                      visitType === '复诊'
                        ? 'bg-emerald-700 text-white shadow'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    复诊
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 2. 四诊与病情记录（文字输入 + 导入图片） */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-sm space-y-4">
          <h3 className="text-base font-bold text-slate-900 border-b border-slate-100 pb-3 flex items-center space-x-2">
            <Stethoscope className="w-5 h-5 text-emerald-700" />
            <span>诊疗记录+图片导入</span>
          </h3>

          <textarea
            value={examText}
            onChange={(e) => setExamText(e.target.value)}
            placeholder="请自由输入患者主诉、现病史、望闻问切（面色、舌苔、脉象等）文字记录..."
            rows={5}
            className="w-full bg-slate-50 border border-slate-300 rounded-xl p-3 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 leading-relaxed"
          />

          {renderImageImporter(examImages, setExamImages, '舌苔照片/患者面象/病情/医院化验单/检查报告图片')}
        </div>

        {/* 3. 处方与医嘱（文字输入 + 导入图片） */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-slate-100 pb-3">
            <h3 className="text-base font-bold text-slate-900 flex items-center space-x-2">
              <FileText className="w-5 h-5 text-emerald-700" />
              <span>处方用药与医嘱文字 + 图片导入</span>
            </h3>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-slate-500 shrink-0">快捷插入经典方：</span>
              {(() => {
                const preferred = [
                  '桂枝汤',
                  '麻黄汤',
                  '小柴胡汤',
                  '大柴胡汤',
                  '葛根汤',
                  '白虎汤',
                  '理中丸',
                  '苓桂术甘汤',
                  '四君子汤',
                  '酸枣仁汤',
                ];
                const quickList = preferred
                  .map((n) => formulas.find((f) => f.name === n))
                  .filter((f): f is FormulaTemplate => Boolean(f));
                const list = quickList.length > 0 ? quickList : formulas.slice(0, 10);
                return list.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => handleInsertFormulaText(f)}
                    className="text-xs bg-emerald-50 hover:bg-emerald-100 text-emerald-800 px-2.5 py-1 rounded-lg font-medium border border-emerald-200 transition"
                  >
                    {f.name}
                  </button>
                ));
              })()}
              <button
                type="button"
                onClick={() => setIsFormulaPickerOpen(true)}
                className="text-xs bg-amber-50 hover:bg-amber-100 text-amber-800 px-2.5 py-1 rounded-lg font-semibold border border-amber-300 transition"
              >
                全部经方库 ({formulas.length})
              </button>
            </div>
          </div>

          <textarea
            value={prescriptionText}
            onChange={(e) => setPrescriptionText(e.target.value)}
            placeholder="请自由输入方剂名称、中药组成克数、剂数、煎服法、医嘱或随访备注..."
            rows={5}
            className="w-full bg-slate-50 border border-slate-300 rounded-xl p-3 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 leading-relaxed"
          />

          {renderImageImporter(
            prescriptionImages,
            setPrescriptionImages,
            '手写处方笺 / 药方拍照图片'
          )}
        </div>

        {/* 5. Submit Bar */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-3 pt-2 pb-28 md:pb-12">
          <button
            type="button"
            onClick={onCancel}
            className="w-full sm:w-auto px-6 py-3 rounded-xl border border-slate-300 text-slate-700 font-medium text-sm hover:bg-slate-100 transition text-center justify-center flex items-center"
          >
            取消
          </button>
          <button
            type="submit"
            className="w-full sm:w-auto px-8 py-3 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white font-bold text-sm shadow-lg flex items-center justify-center space-x-2 transition"
          >
            <Check className="w-5 h-5" />
            <span>{editingVisit ? '保存修改医案' : '保存患者看诊资料'}</span>
          </button>
        </div>
      </form>

      {isQuickAddPatientOpen && (
        <NewPatientModal
          submitLabel="保存并选中患者"
          onClose={() => setIsQuickAddPatientOpen(false)}
          onSavePatient={(newPatient) => {
            onAddPatient?.(newPatient);
            setPatientId(newPatient.id);
            setIsQuickAddPatientOpen(false);
          }}
        />
      )}

      {/* High-res Image Preview Lightbox Modal */}
      {previewModalImage && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 select-none"
          onClick={() => setPreviewModalImage(null)}
        >
          <div
            className="relative max-w-4xl max-h-[92vh] flex flex-col items-center"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setPreviewModalImage(null)}
              className="absolute -top-11 right-0 sm:-right-4 bg-white/20 hover:bg-white/40 text-white p-2 rounded-full backdrop-blur-md transition shadow"
              title="关闭预览"
              aria-label="关闭预览"
            >
              <X className="w-5 h-5 sm:w-6 sm:h-6" />
            </button>
            <img
              src={previewModalImage}
              alt="放大查看病历图片"
              className="max-w-full max-h-[82vh] rounded-2xl object-contain shadow-2xl border border-white/20"
            />
            <div className="mt-3 flex items-center space-x-3 text-xs text-slate-300">
              <span>点击空白处关闭</span>
              <span>•</span>
              <a
                href={previewModalImage}
                target="_blank"
                rel="noreferrer"
                download="沐源医话_诊疗高清图片.jpg"
                className="text-amber-300 hover:text-amber-200 underline font-medium"
              >
                保存原图 / 新窗口查看
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Delete Image Confirmation Modal */}
      <ConfirmModal
        isOpen={Boolean(pendingImageDelete)}
        title="确认删除图片"
        previewImage={pendingImageDelete?.imgSrc}
        message="确认从当前看诊记录中移除这张图片吗？移除后需重新上传才能恢复。"
        confirmText="确认删除"
        onCancel={() => setPendingImageDelete(null)}
        onConfirm={() => {
          if (pendingImageDelete) {
            handleRemoveSectionImage(pendingImageDelete.index, pendingImageDelete.setter);
            if (previewModalImage === pendingImageDelete.imgSrc) {
              setPreviewModalImage(null);
            }
          }
          setPendingImageDelete(null);
        }}
      />

      {isFormulaPickerOpen && (
        <FormulaLibraryModal
          formulas={formulas}
          onClose={() => setIsFormulaPickerOpen(false)}
          onSelectFormula={(formula) => {
            handleInsertFormulaText(formula);
            setIsFormulaPickerOpen(false);
          }}
        />
      )}
    </div>
  );
};
