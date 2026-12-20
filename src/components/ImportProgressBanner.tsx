import React from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileSearch,
  Loader2,
  Upload,
} from 'lucide-react';

export type ImportStatusPhase =
  | 'idle'
  | 'starting'
  | 'reading'
  | 'parsing'
  | 'ready'
  | 'importing'
  | 'success'
  | 'error';

export interface ImportStatusState {
  phase: ImportStatusPhase;
  progress: number; // 0 - 100
  title: string;
  detail?: string;
}

export const IDLE_IMPORT_STATUS: ImportStatusState = {
  phase: 'idle',
  progress: 0,
  title: '',
  detail: '',
};

interface ImportProgressBannerProps {
  status: ImportStatusState;
  className?: string;
  showSteps?: boolean;
}

const STEP_LABELS = ['开始导入', '读取解析', '正在导入', '导入完成'] as const;

const getStepIndex = (phase: ImportStatusPhase): number => {
  switch (phase) {
    case 'starting':
      return 0;
    case 'reading':
    case 'parsing':
      return 1;
    case 'ready':
    case 'importing':
      return 2;
    case 'success':
      return 3;
    default:
      return -1;
  }
};

export const ImportProgressBanner: React.FC<ImportProgressBannerProps> = ({
  status,
  className = '',
  showSteps = true,
}) => {
  if (status.phase === 'idle') return null;

  const progress = Math.max(0, Math.min(100, Math.round(status.progress)));
  const isError = status.phase === 'error';
  const isSuccess = status.phase === 'success';
  const isReady = status.phase === 'ready';
  const isActive =
    status.phase === 'starting' ||
    status.phase === 'reading' ||
    status.phase === 'parsing' ||
    status.phase === 'importing';

  const containerStyle = isError
    ? 'bg-red-50 border-red-200 text-red-900'
    : isSuccess
      ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
      : isReady
        ? 'bg-sky-50 border-sky-200 text-sky-950'
        : 'bg-emerald-50/80 border-emerald-200 text-emerald-950';

  const barTrackStyle = isError
    ? 'bg-red-100'
    : isReady
      ? 'bg-sky-100'
      : 'bg-emerald-100';

  const barFillStyle = isError
    ? 'bg-red-600'
    : isSuccess
      ? 'bg-emerald-600'
      : isReady
        ? 'bg-sky-600'
        : 'bg-emerald-700';

  const activeStepIdx = getStepIndex(status.phase);

  return (
    <div
      role="status"
      aria-live="polite"
      className={`rounded-2xl border p-3.5 space-y-2.5 transition-all ${containerStyle} ${className}`}
    >
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex items-start gap-2 min-w-0">
          {isError ? (
            <AlertCircle className="w-4 h-4 sm:w-5 sm:h-5 text-red-600 shrink-0 mt-0.5" />
          ) : isSuccess ? (
            <CheckCircle2 className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-600 shrink-0 mt-0.5" />
          ) : isReady ? (
            <FileSearch className="w-4 h-4 sm:w-5 sm:h-5 text-sky-700 shrink-0 mt-0.5" />
          ) : status.phase === 'starting' ? (
            <Upload className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-700 shrink-0 mt-0.5 animate-pulse" />
          ) : (
            <Loader2 className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-700 shrink-0 mt-0.5 animate-spin" />
          )}

          <div className="min-w-0 space-y-0.5">
            <p className="text-xs sm:text-sm font-bold leading-snug break-words">
              {status.title}
            </p>
            {status.detail && (
              <p className="text-[11px] sm:text-xs opacity-90 leading-relaxed break-words">
                {status.detail}
              </p>
            )}
          </div>
        </div>

        <span
          className={`text-xs sm:text-sm font-bold tabular-nums shrink-0 ${
            isError
              ? 'text-red-700'
              : isSuccess
                ? 'text-emerald-700'
                : isReady
                  ? 'text-sky-800'
                  : 'text-emerald-800'
          }`}
        >
          {progress}%
        </span>
      </div>

      {/* Progress Bar */}
      <div className={`w-full h-2 rounded-full overflow-hidden ${barTrackStyle}`}>
        <div
          className={`h-full rounded-full transition-all duration-300 ease-out ${barFillStyle} ${
            isActive ? 'animate-pulse' : ''
          }`}
          style={{ width: `${progress}%` }}
        />
      </div>

      {/* Stage Trail */}
      {showSteps && !isError && activeStepIdx >= 0 && (
        <div className="grid grid-cols-4 gap-1 pt-0.5">
          {STEP_LABELS.map((label, idx) => {
            const done = isSuccess || idx < activeStepIdx;
            const current = !isSuccess && idx === activeStepIdx;
            return (
              <div
                key={label}
                className={`text-[10px] sm:text-[11px] text-center py-1 px-1 rounded-lg border font-semibold truncate transition-colors ${
                  done
                    ? 'bg-emerald-100/80 border-emerald-300 text-emerald-900'
                    : current
                      ? 'bg-white border-emerald-500 text-emerald-900 shadow-xs'
                      : 'bg-white/50 border-transparent text-slate-400'
                }`}
              >
                {done ? `✓ ${label}` : label}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
