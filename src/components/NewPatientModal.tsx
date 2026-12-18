import React, { useState } from 'react';
import { Patient } from '../types';
import { X, UserPlus, Edit3, Check, AlertCircle } from 'lucide-react';

interface NewPatientModalProps {
  initialName?: string;
  editingPatient?: Patient | null;
  submitLabel?: string;
  onClose: () => void;
  onSavePatient: (patient: Patient) => void;
}

const getTodayStr = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
};

export const NewPatientModal: React.FC<NewPatientModalProps> = ({
  initialName = '',
  editingPatient = null,
  submitLabel,
  onClose,
  onSavePatient,
}) => {
  const isEditing = Boolean(editingPatient);
  const [name, setName] = useState(editingPatient?.name ?? initialName);
  const [gender, setGender] = useState<'男' | '女'>(editingPatient?.gender ?? '男');
  const [ageInput, setAgeInput] = useState<string>(
    editingPatient ? String(editingPatient.age) : '45'
  );
  const [phone, setPhone] = useState(editingPatient?.phone ?? '');
  const [pinyin, setPinyin] = useState(editingPatient?.pinyin ?? '');
  const [firstVisitDate, setFirstVisitDate] = useState(
    editingPatient?.firstVisitDate || getTodayStr()
  );
  const [tagsInput, setTagsInput] = useState(
    editingPatient ? editingPatient.tags.join('，') : '初诊患者'
  );
  const [allergies, setAllergies] = useState(editingPatient?.allergies ?? '无');
  const [address, setAddress] = useState(editingPatient?.address ?? '');
  const [formError, setFormError] = useState('');

  const generatePinyin = (str: string) => {
    return str.toLowerCase().replace(/[^a-z]/g, '');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const trimmedName = name.trim();
    if (!trimmedName) {
      setFormError('请输入患者姓名后再保存。');
      return;
    }

    const parsedAge = Number(ageInput);
    const safeAge =
      Number.isFinite(parsedAge) && parsedAge > 0 && parsedAge <= 150
        ? Math.round(parsedAge)
        : 30;

    const resolvedPinyin =
      pinyin.trim().toLowerCase() ||
      (editingPatient && trimmedName === editingPatient.name
        ? editingPatient.pinyin
        : generatePinyin(trimmedName) || 'pat');

    const patientPayload: Patient = {
      id: editingPatient?.id || 'p-' + Date.now(),
      name: trimmedName,
      gender,
      age: safeAge,
      phone: phone.trim(),
      pinyin: resolvedPinyin,
      firstVisitDate: firstVisitDate.trim() || getTodayStr(),
      tags: tagsInput
        .split(/[,，\s]+/)
        .map((t) => t.trim())
        .filter(Boolean),
      allergies: allergies.trim() || '无',
      address: address.trim(),
      createdAt: editingPatient?.createdAt,
      updatedAt: Date.now(),
    };

    onSavePatient(patientPayload);
  };

  const resolvedSubmitLabel =
    submitLabel || (isEditing ? '保存档案修改' : '保存并开始看诊');

  return (
    <div className="fixed inset-0 z-[60] bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl sm:rounded-3xl max-w-lg w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden border border-slate-100">
        <div className="bg-emerald-900 text-white px-5 sm:px-6 py-4 flex items-center justify-between shrink-0">
          <div className="flex items-center space-x-2">
            {isEditing ? (
              <Edit3 className="w-5 h-5 text-amber-300" />
            ) : (
              <UserPlus className="w-5 h-5 text-amber-300" />
            )}
            <h3 className="text-base sm:text-lg font-bold">
              {isEditing ? '修改患者档案' : '新建患者档案'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭窗口"
            className="text-emerald-300 hover:text-white p-1.5 rounded-lg transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-4 overflow-y-auto flex-1">
          {formError && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-3.5 py-2.5 rounded-xl text-xs font-medium flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 text-red-500 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3.5 sm:gap-4">
            <div className="col-span-2 sm:col-span-1">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                患者姓名 *
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (formError) setFormError('');
                }}
                placeholder="如：张三"
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2.5 text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                autoFocus
              />
            </div>

            <div className="col-span-2 sm:col-span-1">
              <label className="block text-xs font-semibold text-slate-700 mb-1">性别</label>
              <div className="flex bg-slate-100 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => setGender('男')}
                  className={`flex-1 py-2 rounded-lg text-xs font-bold transition ${
                    gender === '男' ? 'bg-emerald-700 text-white shadow' : 'text-slate-600'
                  }`}
                >
                  男
                </button>
                <button
                  type="button"
                  onClick={() => setGender('女')}
                  className={`flex-1 py-2 rounded-lg text-xs font-bold transition ${
                    gender === '女' ? 'bg-emerald-700 text-white shadow' : 'text-slate-600'
                  }`}
                >
                  女
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3.5 sm:gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">年龄</label>
              <input
                type="number"
                value={ageInput}
                onChange={(e) => setAgeInput(e.target.value)}
                min={1}
                max={150}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2.5 text-sm font-bold text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                手机号码
              </label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="13800138000"
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3.5 sm:gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                建档日期
              </label>
              <input
                type="date"
                value={firstVisitDate}
                onChange={(e) => setFirstVisitDate(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-800"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                拼音简码 (检索用)
              </label>
              <input
                type="text"
                value={pinyin}
                onChange={(e) => setPinyin(e.target.value)}
                placeholder="如：zs（选填）"
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-800"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              临床标签 (用逗号分隔)
            </label>
            <input
              type="text"
              value={tagsInput}
              onChange={(e) => setTagsInput(e.target.value)}
              placeholder="如：胸痹, 高血压, 气阴两虚"
              className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-800"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">过敏史</label>
            <input
              type="text"
              value={allergies}
              onChange={(e) => setAllergies(e.target.value)}
              placeholder="如：无药物过敏史"
              className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-800"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              家庭住址
            </label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="如：北京市朝阳区..."
              className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-800"
            />
          </div>

          <div className="pt-3 flex items-center justify-end space-x-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 rounded-xl border border-slate-300 text-slate-700 font-medium text-sm hover:bg-slate-50 transition whitespace-nowrap"
            >
              取消
            </button>
            <button
              type="submit"
              className="px-6 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white font-bold text-sm shadow-md flex items-center space-x-1.5 transition whitespace-nowrap"
            >
              <Check className="w-4 h-4 shrink-0" />
              <span>{resolvedSubmitLabel}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

