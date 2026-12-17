import React, { useState } from 'react';
import { Patient, VisitRecord, Herb, FormulaTemplate } from '../types';
import { Stethoscope, Sparkles, Plus, Trash2, ArrowLeft, Check, BookOpen, Clock, AlertCircle, Camera, Image as ImageIcon, X, PlusCircle, UserPlus } from 'lucide-react';
import { GoogleGenAI } from '@google/genai';
import { NewPatientModal } from './NewPatientModal';

interface ConsultationFormProps {
  patients: Patient[];
  selectedPatientId?: string;
  editingVisit?: VisitRecord | null;
  onAddPatient?: (patient: Patient) => void;
  onSaveVisit: (visit: VisitRecord) => void;
  onCancel: () => void;
  formulas: FormulaTemplate[];
}

export const ConsultationForm: React.FC<ConsultationFormProps> = ({
  patients,
  selectedPatientId,
  editingVisit,
  onAddPatient,
  onSaveVisit,
  onCancel,
  formulas
}) => {
  const [patientId, setPatientId] = useState(editingVisit?.patientId || selectedPatientId || (patients[0]?.id || ''));
  const [isQuickAddPatientOpen, setIsQuickAddPatientOpen] = useState(false);
  const [visitType, setVisitType] = useState<'初诊' | '复诊'>(editingVisit?.visitType || '复诊');
  
  // 望诊
  const [complexion, setComplexion] = useState(editingVisit?.wangZhen.complexion || '');
  const [spirit, setSpirit] = useState(editingVisit?.wangZhen.spirit || '');
  const [tongueBody, setTongueBody] = useState(editingVisit?.wangZhen.tongueBody || '');
  const [tongueCoat, setTongueCoat] = useState(editingVisit?.wangZhen.tongueCoat || '');
  const [sublingual, setSublingual] = useState(editingVisit?.wangZhen.sublingual || '');
  const [wangZhenCustom, setWangZhenCustom] = useState(editingVisit?.wangZhen.customNote || '');

  // 闻诊
  const [voice, setVoice] = useState(editingVisit?.wenZhen.voice || '');
  const [breath, setBreath] = useState(editingVisit?.wenZhen.breath || '');
  const [wenZhenCustom, setWenZhenCustom] = useState(editingVisit?.wenZhen.customNote || '');

  // 问诊
  const [chiefComplaint, setChiefComplaint] = useState(editingVisit?.wenZhenInquiry.chiefComplaint || '');
  const [presentIllness, setPresentIllness] = useState(editingVisit?.wenZhenInquiry.presentIllness || '');
  const [coldHeat, setColdHeat] = useState(editingVisit?.wenZhenInquiry.coldHeat || '');
  const [sweat, setSweat] = useState(editingVisit?.wenZhenInquiry.sweat || '');
  const [headBody, setHeadBody] = useState(editingVisit?.wenZhenInquiry.headBody || '');
  const [dietDigest, setDietDigest] = useState(editingVisit?.wenZhenInquiry.dietDigest || '');
  const [sleep, setSleep] = useState(editingVisit?.wenZhenInquiry.sleep || '');
  const [stoolsUrine, setStoolsUrine] = useState(editingVisit?.wenZhenInquiry.stoolsUrine || '');
  const [wenZhenInquiryCustom, setWenZhenInquiryCustom] = useState(editingVisit?.wenZhenInquiry.customNote || '');

  // 切诊
  const [pulse, setPulse] = useState(editingVisit?.qieZhen.pulse || '');
  const [abdomen, setAbdomen] = useState(editingVisit?.qieZhen.abdomen || '');
  const [qieZhenCustom, setQieZhenCustom] = useState(editingVisit?.qieZhen.customNote || '');

  // 辨证论治
  const [diagnosis, setDiagnosis] = useState(editingVisit?.diagnosis || '');
  const [syndrome, setSyndrome] = useState(editingVisit?.syndrome || '');
  const [pathogenesis, setPathogenesis] = useState(editingVisit?.pathogenesis || '');

  // 处方
  const [formulaName, setFormulaName] = useState(editingVisit?.formulaName || '');
  const [herbs, setHerbs] = useState<Herb[]>(editingVisit?.herbs || [
    { name: '党参', dosage: '15g' },
    { name: '白术', dosage: '15g' },
    { name: '茯苓', dosage: '15g' },
    { name: '炙甘草', dosage: '6g' }
  ]);
  const [dosesCount, setDosesCount] = useState<number>(editingVisit?.dosesCount || 7);
  const [usage, setUsage] = useState(editingVisit?.usage || '水煎服，每日一剂，早晚温服。');
  const [advice, setAdvice] = useState(editingVisit?.advice || '注意调畅情志，起居有常，忌食生冷油腻。');
  const [customContent, setCustomContent] = useState(editingVisit?.customContent || '');

  // Images state (Local Base64 storage)
  const [images, setImages] = useState<string[]>(editingVisit?.images || []);

  // AI loading state
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');

  const currentPatient = patients.find(p => p.id === patientId);

  // Handle image upload from computer or phone camera
  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;
    Array.from(files).forEach(file => {
      const reader = new FileReader();
      reader.onload = (event) => {
        const base64Str = event.target?.result as string;
        if (base64Str) {
          setImages(prev => [...prev, base64Str]);
        }
      };
      reader.readAsDataURL(file);
    });
  };

  const handleRemoveImage = (index: number) => {
    setImages(images.filter((_, i) => i !== index));
  };

  // Quick sample template fill matching user prompt ("腰痛，头晕头痛……")
  const handleFillSampleTemplate = () => {
    setChiefComplaint('突发或反复腰痛，伴头晕头痛，睡眠欠佳。');
    setPresentIllness('患者近期劳累后出现腰部酸痛，牵扯下肢，伴头部昏沉胀痛，遇劳加重。');
    setComplexion('面色少华');
    setSpirit('神情疲倦');
    setTongueBody('舌质淡暗，边有齿痕');
    setTongueCoat('苔白腻');
    setPulse('脉沉细弦');
    setDiagnosis('腰痛病、眩晕');
    setSyndrome('气虚血瘀兼肝阳上亢证');
    setPathogenesis('肾气亏虚，气虚血瘀，清阳不升。');
    setFormulaName('独活寄生汤合天麻钩藤饮加减');
    setHerbs([
      { name: '独活', dosage: '12g' },
      { name: '桑寄生', dosage: '15g' },
      { name: '杜仲', dosage: '15g' },
      { name: '牛膝', dosage: '12g' },
      { name: '天麻', dosage: '10g' },
      { name: '钩藤', dosage: '15g', note: '后下' },
      { name: '川芎', dosage: '10g' },
      { name: '赤芍', dosage: '12g' },
      { name: '炙甘草', dosage: '6g' }
    ]);
  };

  const handleAddHerb = () => {
    setHerbs([...herbs, { name: '', dosage: '10g' }]);
  };

  const handleRemoveHerb = (index: number) => {
    setHerbs(herbs.filter((_, i) => i !== index));
  };

  const handleHerbChange = (index: number, field: keyof Herb, value: string) => {
    const updated = [...herbs];
    updated[index] = { ...updated[index], [field]: value };
    setHerbs(updated);
  };

  const handleApplyFormula = (f: FormulaTemplate) => {
    setFormulaName(f.name);
    setHerbs([...f.composition]);
  };

  // AI Assistant using Gemini API
  const handleAiAnalyze = async () => {
    setIsAiLoading(true);
    setAiError('');
    try {
      const ai = new GoogleGenAI();
      const prompt = `你是一位资深的中医临床专家。请根据以下患者的四诊信息进行中医辨证论治分析，并给出【中医诊断】、【证候】、【病机分析】以及【推荐方剂与药味加减】建议：
患者性别：${currentPatient?.gender || '未填'}，年龄：${currentPatient?.age || '未填'}岁
主诉：${chiefComplaint || '无'}
现病史：${presentIllness || '无'}
望诊：面色 ${complexion || '无'}，神态 ${spirit || '无'}，舌质 ${tongueBody || '无'}，舌苔 ${tongueCoat || '无'}
闻诊：语音 ${voice || '无'}，呼吸 ${breath || '无'}
问诊：寒热 ${coldHeat || '无'}，汗出 ${sweat || '无'}，饮食 ${dietDigest || '无'}，睡眠 ${sleep || '无'}，二便 ${stoolsUrine || '无'}
切诊：脉象 ${pulse || '无'}，腹诊 ${abdomen || '无'}

请严格按照以下JSON格式返回结果（只返回合法的JSON，不要有Markdown代码块之外的多余解释）：
{
  "diagnosis": "...",
  "syndrome": "...",
  "pathogenesis": "...",
  "formulaName": "...",
  "herbs": [{"name": "药名", "dosage": "克数", "note": "备注"}],
  "advice": "..."
}`;

      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: prompt
      });

      const text = response.text || '';
      const jsonStr = text.replace(/```json/g, '').replace(/```/g, '').trim();
      const data = JSON.parse(jsonStr);

      if (data.diagnosis) setDiagnosis(data.diagnosis);
      if (data.syndrome) setSyndrome(data.syndrome);
      if (data.pathogenesis) setPathogenesis(data.pathogenesis);
      if (data.formulaName) setFormulaName(data.formulaName);
      if (data.herbs && Array.isArray(data.herbs)) setHerbs(data.herbs);
      if (data.advice) setAdvice(data.advice);
    } catch (err: any) {
      console.error(err);
      setAiError('AI 智能辨证调用失败，请检查网络或自行填写。');
    } finally {
      setIsAiLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPatient) {
      alert('请选择患者');
      return;
    }
    const now = new Date();
    const dateStr = editingVisit?.date || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    const visit: VisitRecord = {
      id: editingVisit?.id || ('v-' + Date.now()),
      patientId: currentPatient.id,
      patientName: currentPatient.name,
      date: dateStr,
      visitType,
      wangZhen: { complexion, spirit, tongueBody, tongueCoat, sublingual, customNote: wangZhenCustom },
      wenZhen: { voice, breath, customNote: wenZhenCustom },
      wenZhenInquiry: { chiefComplaint, presentIllness, coldHeat, sweat, headBody, dietDigest, sleep, stoolsUrine, customNote: wenZhenInquiryCustom },
      qieZhen: { pulse, abdomen, customNote: qieZhenCustom },
      diagnosis: diagnosis || '中医杂病',
      syndrome: syndrome || '气血阴阳失调',
      pathogenesis,
      formulaName: formulaName || '自拟方',
      herbs: herbs.filter(h => h.name.trim() !== ''),
      dosesCount,
      usage,
      advice,
      images,
      customContent
    };

    onSaveVisit(visit);
  };

  return (
    <div className="max-w-5xl mx-auto px-2.5 sm:px-4 py-3 sm:py-6 w-full max-w-full overflow-x-hidden">
      {/* Top Bar */}
      <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
        <button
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
            className="flex items-center space-x-1.5 bg-slate-800 hover:bg-slate-700 text-white px-3.5 py-2 rounded-xl text-xs font-bold transition shadow-sm"
          >
            <span>✨ 填入腰痛/头晕样例</span>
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

      {aiError && (
        <div className="mb-4 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm flex items-center space-x-2">
          <AlertCircle className="w-5 h-5 text-red-500 flex-shrink-0" />
          <span>{aiError}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Patient Header Card */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-slate-900 flex flex-wrap items-center gap-2">
                <span>{editingVisit ? '修改中医临床医案' : '书写患者看诊资料'}</span>
                <span className="text-xs bg-emerald-100 text-emerald-800 px-2.5 py-0.5 rounded-full font-medium">四诊合参与自定义扩展</span>
              </h2>
              <p className="text-xs text-slate-500 mt-1">支持记录主诉、诊断、处方及各模块下方的自定义内容扩展。</p>
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 w-full sm:w-auto">
              <div className="w-full sm:w-auto min-w-0">
                <label className="block text-xs font-semibold text-slate-600 mb-1">选择患者（可直接添加新患者）</label>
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
                    {patients.map(p => (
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
                <label className="block text-xs font-semibold text-slate-600 mb-1">就诊类型</label>
                <div className="flex bg-slate-100 p-1 rounded-xl w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={() => setVisitType('初诊')}
                    className={`flex-1 sm:flex-none px-4 py-1.5 rounded-lg text-xs font-bold transition ${visitType === '初诊' ? 'bg-emerald-700 text-white shadow' : 'text-slate-600 hover:text-slate-900'}`}
                  >
                    初诊
                  </button>
                  <button
                    type="button"
                    onClick={() => setVisitType('复诊')}
                    className={`flex-1 sm:flex-none px-4 py-1.5 rounded-lg text-xs font-bold transition ${visitType === '复诊' ? 'bg-emerald-700 text-white shadow' : 'text-slate-600 hover:text-slate-900'}`}
                  >
                    复诊
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 四诊合参模块 (Four Examinations) */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-6">
          <h3 className="text-base font-bold text-slate-900 border-b border-slate-100 pb-3 flex items-center space-x-2">
            <Stethoscope className="w-5 h-5 text-emerald-700" />
            <span>四诊合参 (望、闻、问、切)</span>
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* 1. 望诊 */}
            <div className="space-y-4 bg-slate-50/70 p-4 rounded-xl border border-slate-100">
              <h4 className="text-xs font-bold text-emerald-800 uppercase tracking-wider">一、望诊 (Inspection)</h4>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">面色神态</label>
                  <input
                    type="text"
                    value={complexion}
                    onChange={(e) => setComplexion(e.target.value)}
                    placeholder="如：面色少华、黯淡"
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">神气</label>
                  <input
                    type="text"
                    value={spirit}
                    onChange={(e) => setSpirit(e.target.value)}
                    placeholder="如：神疲乏力、精神尚可"
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">舌质</label>
                  <input
                    type="text"
                    value={tongueBody}
                    onChange={(e) => setTongueBody(e.target.value)}
                    placeholder="如：舌质淡暗、胖大有齿痕"
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">舌苔</label>
                  <input
                    type="text"
                    value={tongueCoat}
                    onChange={(e) => setTongueCoat(e.target.value)}
                    placeholder="如：苔白腻、薄黄"
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
              </div>

              {/* 望诊下方自定义内容 */}
              <div className="pt-2 border-t border-slate-200/60">
                <label className="block text-xs font-semibold text-emerald-900 mb-1">+ 自定义望诊补充内容</label>
                <input
                  type="text"
                  value={wangZhenCustom}
                  onChange={(e) => setWangZhenCustom(e.target.value)}
                  placeholder="可在此输入其他望诊细节（如：眼睑浮肿、爪甲微青等）..."
                  className="w-full bg-white border border-emerald-300 rounded-lg px-3 py-2 text-sm text-slate-900"
                />
              </div>
            </div>

            {/* 2. 闻诊 */}
            <div className="space-y-4 bg-slate-50/70 p-4 rounded-xl border border-slate-100">
              <h4 className="text-xs font-bold text-emerald-800 uppercase tracking-wider">二、闻诊 (Auscultation & Olfaction)</h4>
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">语音气息</label>
                  <input
                    type="text"
                    value={voice}
                    onChange={(e) => setVoice(e.target.value)}
                    placeholder="如：语声低微、气短懒言"
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">呼吸气味</label>
                  <input
                    type="text"
                    value={breath}
                    onChange={(e) => setBreath(e.target.value)}
                    placeholder="如：呼吸稍促、无异常气味"
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
              </div>

              {/* 闻诊下方自定义内容 */}
              <div className="pt-2 border-t border-slate-200/60">
                <label className="block text-xs font-semibold text-emerald-900 mb-1">+ 自定义闻诊补充内容</label>
                <input
                  type="text"
                  value={wenZhenCustom}
                  onChange={(e) => setWenZhenCustom(e.target.value)}
                  placeholder="可在此输入其他闻诊细节（如：咳嗽音色、异常气味等）..."
                  className="w-full bg-white border border-emerald-300 rounded-lg px-3 py-2 text-sm text-slate-900"
                />
              </div>
            </div>
          </div>

          {/* 3. 问诊 */}
          <div className="space-y-4 bg-slate-50/70 p-4 rounded-xl border border-slate-100">
            <h4 className="text-xs font-bold text-emerald-800 uppercase tracking-wider">三、问诊 (主诉、现病史与症状)</h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-emerald-900 mb-1">主诉 (Chief Complaint) *</label>
                <input
                  type="text"
                  value={chiefComplaint}
                  onChange={(e) => setChiefComplaint(e.target.value)}
                  placeholder="如：小明，男，50岁，腰痛，头晕头痛……"
                  className="w-full bg-white border border-emerald-300 rounded-lg px-3 py-2.5 text-sm font-bold text-slate-900"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">现病史与诱因</label>
                <input
                  type="text"
                  value={presentIllness}
                  onChange={(e) => setPresentIllness(e.target.value)}
                  placeholder="如：近期劳累后发作，头部昏沉..."
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">寒热</label>
                <input
                  type="text"
                  value={coldHeat}
                  onChange={(e) => setColdHeat(e.target.value)}
                  placeholder="如：畏寒肢冷"
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">汗出</label>
                <input
                  type="text"
                  value={sweat}
                  onChange={(e) => setSweat(e.target.value)}
                  placeholder="如：活动后微汗"
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">饮食口味</label>
                <input
                  type="text"
                  value={dietDigest}
                  onChange={(e) => setDietDigest(e.target.value)}
                  placeholder="如：纳呆腹胀"
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">睡眠二便</label>
                <input
                  type="text"
                  value={sleep}
                  onChange={(e) => setSleep(e.target.value)}
                  placeholder="如：眠可，大便调"
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm"
                />
              </div>
            </div>

            {/* 问诊下方自定义内容 */}
            <div className="pt-2 border-t border-slate-200/60">
              <label className="block text-xs font-semibold text-emerald-900 mb-1">+ 自定义问诊补充内容</label>
              <input
                type="text"
                value={wenZhenCustom}
                onChange={(e) => setWenZhenCustom(e.target.value)}
                placeholder="可在此输入其他问诊细节（如：既往病史、家族史、情志因素等）..."
                className="w-full bg-white border border-emerald-300 rounded-lg px-3 py-2 text-sm text-slate-900"
              />
            </div>
          </div>

          {/* 4. 切诊 */}
          <div className="space-y-4 bg-slate-50/70 p-4 rounded-xl border border-slate-100">
            <h4 className="text-xs font-bold text-emerald-800 uppercase tracking-wider">四、切诊 (Palpation - 脉诊与体查)</h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">脉象 (Pulse)</label>
                <input
                  type="text"
                  value={pulse}
                  onChange={(e) => setPulse(e.target.value)}
                  placeholder="如：脉沉细弦"
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm font-medium text-emerald-900"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">腹诊/局部压痛</label>
                <input
                  type="text"
                  value={abdomen}
                  onChange={(e) => setAbdomen(e.target.value)}
                  placeholder="如：腰肌局部压痛"
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm"
                />
              </div>
            </div>

            {/* 切诊下方自定义内容 */}
            <div className="pt-2 border-t border-slate-200/60">
              <label className="block text-xs font-semibold text-emerald-900 mb-1">+ 自定义切诊补充内容</label>
              <input
                type="text"
                value={qieZhenCustom}
                onChange={(e) => setQieZhenCustom(e.target.value)}
                placeholder="可在此输入其他体查或触诊备注..."
                className="w-full bg-white border border-emerald-300 rounded-lg px-3 py-2 text-sm text-slate-900"
              />
            </div>
          </div>
        </div>

        {/* 诊断与处方模块 (Diagnosis & Prescription) */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
          <h3 className="text-base font-bold text-slate-900 border-b border-slate-100 pb-3 flex items-center space-x-2">
            <BookOpen className="w-5 h-5 text-emerald-700" />
            <span>诊断与处方 (Diagnosis & Prescription)</span>
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-emerald-900 mb-1">诊断 (Diagnosis) *</label>
              <input
                type="text"
                value={diagnosis}
                onChange={(e) => setDiagnosis(e.target.value)}
                placeholder="如：腰痛病、眩晕"
                className="w-full bg-white border border-emerald-300 rounded-xl px-3 py-2.5 text-sm font-bold text-emerald-900"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">中医证候 (Syndrome)</label>
              <input
                type="text"
                value={syndrome}
                onChange={(e) => setSyndrome(e.target.value)}
                placeholder="如：气虚血瘀兼肝阳上亢证"
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2.5 text-sm font-bold text-slate-900"
              />
            </div>
          </div>
        </div>

        {/* 中药处方与拍照插入图片模块 (Prescription & Local Image Attachment) */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-sm space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <h3 className="text-base font-bold text-slate-900 flex items-center space-x-2">
              <span className="text-emerald-700">中药处方与诊疗图片本地存储</span>
            </h3>
            <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto">
              <span className="text-xs text-slate-500 shrink-0">快捷加载经典方：</span>
              <div className="flex flex-wrap gap-1">
                {formulas.map(f => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => handleApplyFormula(f)}
                    className="text-xs bg-emerald-50 hover:bg-emerald-100 text-emerald-800 px-2.5 py-1 rounded-lg font-medium border border-emerald-200 transition"
                  >
                    {f.name}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">处方名称 (Formula Name)</label>
              <input
                type="text"
                value={formulaName}
                onChange={(e) => setFormulaName(e.target.value)}
                placeholder="如：独活寄生汤合天麻钩藤饮加减"
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm font-bold text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">剂数</label>
              <div className="flex items-center space-x-2">
                <input
                  type="number"
                  value={dosesCount}
                  onChange={(e) => setDosesCount(parseInt(e.target.value) || 1)}
                  min={1}
                  max={30}
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm font-bold text-slate-900 text-center"
                />
                <span className="text-sm text-slate-600">剂</span>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-700 uppercase">药味与克数清单 ({herbs.length} 味)</label>
              <button
                type="button"
                onClick={handleAddHerb}
                className="text-xs bg-emerald-700 hover:bg-emerald-600 text-white px-3 py-1.5 rounded-lg font-medium flex items-center space-x-1 transition shadow-sm"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>添加药材</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {herbs.map((herb, idx) => (
                <div key={idx} className="flex items-center space-x-2 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                  <span className="text-xs font-bold text-slate-400 w-5 shrink-0">{idx + 1}.</span>
                  <input
                    type="text"
                    value={herb.name}
                    onChange={(e) => handleHerbChange(idx, 'name', e.target.value)}
                    placeholder="药名 (如: 党参)"
                    className="flex-1 min-w-0 bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm font-medium"
                  />
                  <input
                    type="text"
                    value={herb.dosage}
                    onChange={(e) => handleHerbChange(idx, 'dosage', e.target.value)}
                    placeholder="剂量 (如: 15g)"
                    className="w-16 sm:w-20 shrink-0 bg-white border border-slate-300 rounded-lg px-2 py-1.5 text-xs sm:text-sm font-medium text-center"
                  />
                  <button
                    type="button"
                    onClick={() => handleRemoveHerb(idx)}
                    className="text-slate-400 hover:text-red-600 p-1.5 rounded transition shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Local Image Attachment / Camera Snapshot Section */}
          <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <ImageIcon className="w-5 h-5 text-emerald-700" />
                <h4 className="font-bold text-slate-800 text-sm">诊疗过程图片本地存储（舌苔照片、医院检查单等）</h4>
              </div>
              <label className="cursor-pointer bg-emerald-700 hover:bg-emerald-600 text-white px-4 py-2 rounded-xl text-xs font-bold transition flex items-center space-x-1.5 shadow-sm">
                <Camera className="w-4 h-4" />
                <span>拍照 / 导入电脑手机图片</span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  multiple
                  onChange={handleImageUpload}
                  className="hidden"
                />
              </label>
            </div>
            <p className="text-xs text-slate-500">
              舌苔照片与检查单将自动转换为安全格式并**100%本地存储在您的设备中**，支持随时查看与多格式导出。
            </p>

            {images.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                {images.map((img, idx) => (
                  <div key={idx} className="relative group rounded-xl overflow-hidden border border-slate-200 bg-white shadow-xs aspect-square">
                    <img src={img} alt={`诊疗图片 ${idx + 1}`} className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => handleRemoveImage(idx)}
                      className="absolute top-2 right-2 bg-red-600 hover:bg-red-700 text-white p-1 rounded-full shadow transition opacity-80 group-hover:opacity-100"
                      title="删除此图片"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">煎服法</label>
              <input
                type="text"
                value={usage}
                onChange={(e) => setUsage(e.target.value)}
                placeholder="如：水煎服，每日一剂，早晚温服。"
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">医嘱与起居护理</label>
              <input
                type="text"
                value={advice}
                onChange={(e) => setAdvice(e.target.value)}
                placeholder="如：忌食生冷油腻，调畅情志。"
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm"
              />
            </div>
          </div>

          {/* 处方下方自定义自由补充区域 */}
          <div className="pt-4 border-t border-slate-200">
            <label className="block text-xs font-semibold text-emerald-900 mb-1.5">+ 医生自定义自由补充内容与随记</label>
            <textarea
              value={customContent}
              onChange={(e) => setCustomContent(e.target.value)}
              placeholder="可在此处自由书写其他自定义医案内容、随访记录或特殊嘱托..."
              className="w-full h-24 bg-slate-50 border border-emerald-300 rounded-xl p-3 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
        </div>

        {/* Submit Bar */}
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
    </div>
  );
};
