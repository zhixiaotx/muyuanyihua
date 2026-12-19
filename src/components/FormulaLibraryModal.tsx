import React, { useMemo, useState } from 'react';
import { FormulaTemplate } from '../types';
import {
  X,
  BookOpen,
  Search,
  Copy,
  Check,
  ScrollText,
  ChevronDown,
  ChevronUp,
  FileUp,
  Trash2,
  ZoomIn,
} from 'lucide-react';
import { FormulaImportModal } from './FormulaImportModal';
import { ConfirmModal } from './ConfirmModal';

interface FormulaLibraryModalProps {
  formulas: FormulaTemplate[];
  onClose: () => void;
  onSelectFormula?: (formula: FormulaTemplate) => void;
  onAddCustomFormulas?: (formulas: FormulaTemplate[]) => void;
  onDeleteCustomFormula?: (formulaId: string) => void;
}

const SOURCE_FILTERS = ['全部', '自拟/导入', '《伤寒论》', '《金匮要略》', '其他名方'] as const;
type SourceFilter = (typeof SOURCE_FILTERS)[number];

const PAGE_SIZE = 40;

export const FormulaLibraryModal: React.FC<FormulaLibraryModalProps> = ({
  formulas,
  onClose,
  onSelectFormula,
  onAddCustomFormulas,
  onDeleteCustomFormula,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('全部');
  const [selectedSource, setSelectedSource] = useState<SourceFilter>('全部');
  const [visibleCount, setVisibleCount] = useState<number>(PAGE_SIZE);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandedOriginalIds, setExpandedOriginalIds] = useState<Record<string, boolean>>({});
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [previewImg, setPreviewImg] = useState<string | null>(null);
  const [pendingDeleteFormula, setPendingDeleteFormula] = useState<FormulaTemplate | null>(null);

  const customCount = useMemo(
    () => formulas.filter((f) => f.isCustom).length,
    [formulas]
  );

  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    formulas.forEach((f) => {
      counts.set(f.category, (counts.get(f.category) || 0) + 1);
    });
    return [
      { name: '全部', count: formulas.length },
      ...Array.from(counts.entries())
        .sort((a, b) => b[1] - a[1])
        .map(([name, count]) => ({ name, count })),
    ];
  }, [formulas]);

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return formulas.filter((f) => {
      if (selectedCategory !== '全部' && f.category !== selectedCategory) {
        return false;
      }
      if (selectedSource === '自拟/导入' && !f.isCustom) {
        return false;
      }
      if (selectedSource === '《伤寒论》' && !f.source.includes('伤寒论')) {
        return false;
      }
      if (selectedSource === '《金匮要略》' && !f.source.includes('金匮要略')) {
        return false;
      }
      if (
        selectedSource === '其他名方' &&
        (f.isCustom || f.source.includes('伤寒论') || f.source.includes('金匮要略'))
      ) {
        return false;
      }
      if (!q) return true;
      return (
        f.name.toLowerCase().includes(q) ||
        f.category.toLowerCase().includes(q) ||
        f.source.toLowerCase().includes(q) ||
        f.indication.toLowerCase().includes(q) ||
        (f.originalText && f.originalText.toLowerCase().includes(q)) ||
        f.composition.some((h) => h.name.toLowerCase().includes(q))
      );
    });
  }, [formulas, searchTerm, selectedCategory, selectedSource]);

  const displayed = useMemo(
    () => filtered.slice(0, visibleCount),
    [filtered, visibleCount]
  );

  const handleSearchChange = (val: string) => {
    setSearchTerm(val);
    setVisibleCount(PAGE_SIZE);
  };

  const handleCategoryChange = (cat: string) => {
    setSelectedCategory(cat);
    setVisibleCount(PAGE_SIZE);
  };

  const handleSourceChange = (src: SourceFilter) => {
    setSelectedSource(src);
    setVisibleCount(PAGE_SIZE);
  };

  const handleCopyFormula = async (f: FormulaTemplate) => {
    const herbsStr = f.composition
      .map((h) => `${h.name} ${h.dosage}${h.note ? `(${h.note})` : ''}`)
      .join('，');
    const text = [
      `【方名】${f.name}（${f.category} · ${f.source}）`,
      `【组成】${herbsStr}`,
      f.rawDosage ? `【原方剂量】${f.rawDosage}` : '',
      `【主治】${f.indication}`,
      f.usage ? `【用法】${f.usage}` : '',
      f.contraindication ? `【禁忌】${f.contraindication}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(f.id);
      setTimeout(() => setCopiedId((prev) => (prev === f.id ? null : prev)), 1800);
    } catch {
      // Clipboard fallback ignored if browser blocks non-HTTPS copy
    }
  };

  const toggleOriginal = (id: string) => {
    setExpandedOriginalIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl sm:rounded-3xl max-w-4xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden border border-slate-100">
        {/* Header */}
        <div className="bg-emerald-900 text-white px-4 sm:px-6 py-3.5 sm:py-4 flex items-center justify-between flex-shrink-0 gap-2">
          <div className="flex items-center space-x-2 min-w-0">
            <BookOpen className="w-5 h-5 text-amber-300 flex-shrink-0" />
            <h3 className="text-base sm:text-lg font-bold truncate">经典方剂参考库</h3>
            <span className="text-[11px] sm:text-xs bg-emerald-800 text-amber-200 border border-emerald-700 px-2 py-0.5 rounded-md font-medium whitespace-nowrap flex-shrink-0">
              共 {formulas.length} 首{customCount > 0 ? `（含自拟/导入 ${customCount}）` : ''}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {onAddCustomFormulas && (
              <button
                type="button"
                onClick={() => setIsImportOpen(true)}
                className="inline-flex items-center gap-1 text-[11px] sm:text-xs bg-amber-500 hover:bg-amber-400 text-emerald-950 font-bold px-2.5 py-1.5 rounded-lg transition whitespace-nowrap"
              >
                <FileUp className="w-3.5 h-3.5" />
                <span>导入方剂</span>
              </button>
            )}
            <button
              onClick={onClose}
              aria-label="关闭方剂参考库"
              className="text-emerald-300 hover:text-white p-1.5 rounded-lg transition flex-shrink-0"
            >
              <X className="w-5 h-5 sm:w-6 sm:h-6" />
            </button>
          </div>
        </div>

        {/* Search & Filters */}
        <div className="p-3 sm:p-5 border-b border-slate-200 bg-slate-50 flex-shrink-0 space-y-2.5 sm:space-y-3 max-h-[42vh] sm:max-h-none overflow-y-auto">
          <div className="relative">
            <Search className="w-4 h-4 sm:w-5 sm:h-5 text-slate-400 absolute left-3 top-2.5 sm:top-3" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder="搜索方名、药味（如桂枝、柴胡）、主治或条文..."
              className="w-full pl-9 sm:pl-10 pr-9 py-2 sm:py-2.5 bg-white border border-slate-300 rounded-xl text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => handleSearchChange('')}
                className="absolute right-2.5 top-2 sm:top-2.5 text-slate-400 hover:text-slate-600 p-0.5"
                aria-label="清空搜索"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Source & Category Filters */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center flex-wrap gap-1.5 w-full sm:w-auto">
                {SOURCE_FILTERS.map((src) => (
                  <button
                    key={src}
                    type="button"
                    onClick={() => handleSourceChange(src)}
                    className={`px-2 sm:px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-medium whitespace-nowrap transition border ${
                      selectedSource === src
                        ? 'bg-emerald-800 text-white border-emerald-800 shadow-sm'
                        : 'bg-white text-slate-600 border-slate-200 hover:border-emerald-400'
                    }`}
                  >
                    {src === '自拟/导入' ? `自拟/导入 (${customCount})` : src}
                  </button>
                ))}
              </div>
              <span className="text-[11px] text-slate-500 whitespace-nowrap">
                当前匹配 <strong className="text-emerald-700">{filtered.length}</strong> 首经方
              </span>
            </div>

            <div className="flex items-center flex-wrap gap-1.5 w-full">
              {categories.map((cat) => (
                <button
                  key={cat.name}
                  type="button"
                  onClick={() => handleCategoryChange(cat.name)}
                  className={`px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-lg text-[11px] sm:text-xs font-medium whitespace-nowrap transition border ${
                    selectedCategory === cat.name
                      ? 'bg-amber-100 text-amber-900 border-amber-300 font-semibold'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-emerald-50 hover:text-emerald-800'
                  }`}
                >
                  {cat.name} ({cat.count})
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Formula List */}
        <div className="p-3.5 sm:p-6 overflow-y-auto flex-1 min-h-0 space-y-3.5 sm:space-y-4 bg-slate-50/50">
          {filtered.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-slate-500 text-sm">
              未找到匹配的经典方剂，请尝试更换关键词或清除筛选条件。
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3.5 sm:gap-4">
              {displayed.map((f) => {
                const isOriginalExpanded = !!expandedOriginalIds[f.id];
                const isCopied = copiedId === f.id;
                return (
                  <div
                    key={f.id}
                    className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-sm hover:border-emerald-500 transition"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center flex-wrap gap-1.5 sm:gap-2">
                          <h4 className="text-sm sm:text-base font-bold text-slate-900 break-words">
                            {f.name}
                          </h4>
                          <span className="text-[11px] bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-md font-medium whitespace-nowrap">
                            {f.category}
                          </span>
                          <span className="text-[11px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded-md whitespace-nowrap">
                            {f.source}
                          </span>
                          {f.isCustom && (
                            <span className="text-[11px] bg-amber-100 text-amber-800 border border-amber-200 px-2 py-0.5 rounded-md font-semibold whitespace-nowrap">
                              自拟/导入
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 flex-shrink-0">
                        <button
                          type="button"
                          onClick={() => handleCopyFormula(f)}
                          className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-emerald-50 hover:border-emerald-300 text-slate-700 hover:text-emerald-800 transition"
                        >
                          {isCopied ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                              <span className="text-emerald-700 font-medium">已复制</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>复制方剂</span>
                            </>
                          )}
                        </button>
                        {onSelectFormula && (
                          <button
                            type="button"
                            onClick={() => onSelectFormula(f)}
                            className="inline-flex items-center text-xs px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-medium transition"
                          >
                            代入处方
                          </button>
                        )}
                        {f.isCustom && onDeleteCustomFormula && (
                          <button
                            type="button"
                            onClick={() => setPendingDeleteFormula(f)}
                            className="inline-flex items-center p-1.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-600 transition"
                            title="删除此自拟/导入方剂"
                            aria-label="删除此自拟/导入方剂"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <p className="text-xs sm:text-[13px] text-slate-700 mt-2.5 leading-relaxed break-words">
                      <strong className="text-emerald-800">主治与方歌：</strong>
                      {f.indication}
                    </p>

                    <div className="mt-3 pt-3 border-t border-slate-100 space-y-2.5">
                      {f.images && f.images.length > 0 && (
                        <div>
                          <span className="text-xs font-bold text-slate-700 block mb-1.5">
                            方剂附图（{f.images.length} 张）：
                          </span>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            {f.images.map((img, idx) => (
                              <div
                                key={idx}
                                onClick={() => setPreviewImg(img)}
                                className="relative aspect-square rounded-xl overflow-hidden border border-slate-200 bg-slate-50 cursor-zoom-in group"
                              >
                                <img
                                  src={img}
                                  alt={`${f.name} 附图 ${idx + 1}`}
                                  className="w-full h-full object-cover group-hover:scale-105 transition"
                                />
                                <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 transition flex items-center justify-center pointer-events-none">
                                  <ZoomIn className="w-4 h-4 text-white" />
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {f.composition.length > 0 && (
                        <div>
                          <span className="text-xs font-bold text-slate-700 block mb-1.5">
                            组成与剂量：
                          </span>
                          <div className="flex flex-wrap gap-1.5 sm:gap-2">
                            {f.composition.map((herb, idx) => (
                              <span
                                key={idx}
                                className="bg-slate-100 text-slate-800 text-xs px-2.5 py-1 rounded-lg font-medium border border-slate-200"
                              >
                                {herb.name}
                                {herb.dosage && (
                                  <strong className="text-emerald-700 ml-1">{herb.dosage}</strong>
                                )}
                                {herb.note && (
                                  <span className="text-amber-700 ml-0.5">({herb.note})</span>
                                )}
                              </span>
                            ))}
                          </div>
                        {(f.rawDosage || f.modernDosage) && (
                          <div className="mt-2 text-[11px] text-slate-500 space-y-0.5 leading-relaxed break-words">
                            {f.rawDosage && (
                              <p>
                                <span className="font-semibold text-slate-600">原方剂量：</span>
                                {f.rawDosage}
                              </p>
                            )}
                            {f.modernDosage && f.modernDosage !== f.rawDosage && (
                              <p>
                                <span className="font-semibold text-slate-600">现代折算参考：</span>
                                {f.modernDosage}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                      )}

                      {f.usage && (
                        <p className="text-xs text-slate-600 leading-relaxed break-words">
                          <strong className="text-emerald-800">煎服用法：</strong>
                          {f.usage}
                        </p>
                      )}

                      {f.contraindication && (
                        <p className="text-xs text-amber-800 bg-amber-50 p-2.5 rounded-xl border border-amber-200 leading-relaxed break-words">
                          <strong>使用禁忌：</strong>
                          {f.contraindication}
                        </p>
                      )}

                      {f.originalText && (
                        <div className="pt-0.5">
                          <button
                            type="button"
                            onClick={() => toggleOriginal(f.id)}
                            className="inline-flex items-center gap-1 text-[11px] text-emerald-700 hover:text-emerald-900 font-medium"
                          >
                            <ScrollText className="w-3.5 h-3.5" />
                            <span>{isOriginalExpanded ? '收起仲景原文' : '查看仲景原文'}</span>
                            {isOriginalExpanded ? (
                              <ChevronUp className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5" />
                            )}
                          </button>
                          {isOriginalExpanded && (
                            <p className="mt-1.5 text-xs text-slate-600 bg-emerald-50/60 border border-emerald-100 rounded-xl p-2.5 leading-relaxed break-words">
                              {f.originalText}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}

              {filtered.length > visibleCount && (
                <div className="pt-2 flex justify-center">
                  <button
                    type="button"
                    onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                    className="px-5 py-2.5 rounded-xl bg-white border border-emerald-300 text-emerald-800 hover:bg-emerald-50 text-xs sm:text-sm font-semibold shadow-sm transition"
                  >
                    加载更多经方（已显示 {displayed.length} / {filtered.length} 首）
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {isImportOpen && onAddCustomFormulas && (
        <FormulaImportModal
          allowInsertToRx={false}
          onClose={() => setIsImportOpen(false)}
          onSaveFormulas={(newFormulas) => {
            onAddCustomFormulas(newFormulas);
            setSelectedSource('自拟/导入');
          }}
        />
      )}

      {previewImg && (
        <div
          className="fixed inset-0 z-[60] bg-black/85 flex items-center justify-center p-4"
          onClick={() => setPreviewImg(null)}
        >
          <img
            src={previewImg}
            alt="放大查看方剂图片"
            className="max-w-full max-h-[85vh] rounded-2xl object-contain shadow-2xl"
          />
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(pendingDeleteFormula)}
        title="确认删除自拟/导入方剂"
        message={
          pendingDeleteFormula
            ? `确认从方剂库中删除「${pendingDeleteFormula.name}」吗？删除后将同步到云端删除记录，内置经典方不受影响。`
            : ''
        }
        confirmText="确认删除"
        onCancel={() => setPendingDeleteFormula(null)}
        onConfirm={() => {
          if (pendingDeleteFormula && onDeleteCustomFormula) {
            onDeleteCustomFormula(pendingDeleteFormula.id);
          }
          setPendingDeleteFormula(null);
        }}
      />
    </div>
  );
};
