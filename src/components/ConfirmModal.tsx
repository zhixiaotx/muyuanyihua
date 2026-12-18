import React from 'react';
import { AlertTriangle, X, Trash2, CheckCircle2 } from 'lucide-react';

interface ConfirmModalProps {
  isOpen: boolean;
  title: string;
  message: React.ReactNode;
  confirmText?: string;
  cancelText?: string;
  previewImage?: string | null;
  variant?: 'danger' | 'primary';
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  isOpen,
  title,
  message,
  confirmText = '确认删除',
  cancelText = '取消',
  previewImage,
  variant = 'danger',
  onConfirm,
  onCancel,
}) => {
  if (!isOpen) return null;

  const isPrimary = variant === 'primary';

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onCancel}
    >
      <div
        className="bg-white rounded-2xl max-w-sm w-full shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className={`px-5 py-4 border-b flex items-center justify-between ${
            isPrimary ? 'bg-emerald-50 border-emerald-100' : 'bg-red-50 border-red-100'
          }`}
        >
          <div
            className={`flex items-center space-x-2.5 font-bold text-base ${
              isPrimary ? 'text-emerald-800' : 'text-red-700'
            }`}
          >
            <div
              className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                isPrimary ? 'bg-emerald-100' : 'bg-red-100'
              }`}
            >
              {isPrimary ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-700" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-red-600" />
              )}
            </div>
            <span>{title}</span>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className={`p-1 rounded-lg transition ${
              isPrimary ? 'text-emerald-500 hover:text-emerald-800' : 'text-red-400 hover:text-red-700'
            }`}
            aria-label="关闭"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {previewImage && (
            <div className="w-28 h-28 mx-auto rounded-xl overflow-hidden border border-slate-200 shadow-xs bg-slate-50">
              <img
                src={previewImage}
                alt="待删除图片预览"
                className="w-full h-full object-cover"
              />
            </div>
          )}

          <div className="text-sm text-slate-700 leading-relaxed">
            {message}
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs sm:text-sm font-semibold transition"
            >
              {cancelText}
            </button>
            <button
              type="button"
              onClick={onConfirm}
              className={`px-4 py-2 rounded-xl text-white text-xs sm:text-sm font-bold flex items-center space-x-1.5 shadow-sm transition ${
                isPrimary
                  ? 'bg-emerald-700 hover:bg-emerald-600'
                  : 'bg-red-600 hover:bg-red-700'
              }`}
            >
              {isPrimary ? <CheckCircle2 className="w-4 h-4" /> : <Trash2 className="w-4 h-4" />}
              <span>{confirmText}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
