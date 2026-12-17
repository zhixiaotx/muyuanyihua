import React, { useState } from 'react';
import { FormulaTemplate } from '../types';
import { X, BookOpen, Search, Sparkles } from 'lucide-react';

interface FormulaLibraryModalProps {
  formulas: FormulaTemplate[];
  onClose: () => void;
  onSelectFormula?: (formula: FormulaTemplate) => void;
}

export const FormulaLibraryModal: React.FC<FormulaLibraryModalProps> = ({
  formulas,
  onClose,
  onSelectFormula
}) => {
  const [searchTerm, setSearchTerm] = useState('');

  const filtered = formulas.filter(f => 
    f.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    f.category.toLowerCase().includes(searchTerm.toLowerCase()) ||
    f.indication.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-3xl max-w-3xl w-full max-h-[85vh] flex flex-col shadow-2xl overflow-hidden border border-slate-100">
        <div className="bg-emerald-900 text-white px-6 py-4 flex items-center justify-between flex-shrink-0">
          <div className="flex items-center space-x-2">
            <BookOpen className="w-5 h-5 text-amber-300" />
            <h3 className="text-lg font-bold">经典方剂参考库</h3>
          </div>
          <button onClick={onClose} className="text-emerald-300 hover:text-white p-1 rounded-lg transition">
            <X className="w-6 h-6" />
          </button>
        </div>

        <div className="p-6 border-b border-slate-200 bg-slate-50 flex-shrink-0">
          <div className="relative">
            <Search className="w-5 h-5 text-slate-400 absolute left-3 top-3" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="搜索方剂名（如：小柴胡汤、四君子汤）、分类或主治..."
              className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
        </div>

        <div className="p-6 overflow-y-auto flex-1 space-y-4 bg-slate-50/50">
          <div className="grid grid-cols-1 gap-4">
            {filtered.map(f => (
              <div key={f.id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm hover:border-emerald-500 transition">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="flex items-center space-x-2">
                      <h4 className="text-base font-bold text-slate-900">{f.name}</h4>
                      <span className="text-xs bg-emerald-100 text-emerald-800 px-2.5 py-0.5 rounded-full font-medium">{f.category}</span>
                      <span className="text-xs text-slate-400">{f.source}</span>
                    </div>
                    <p className="text-xs text-slate-600 mt-2">
                      <strong className="text-emerald-800">主治：</strong>{f.indication}
                    </p>
                  </div>
                </div>

                <div className="mt-3 pt-3 border-t border-slate-100">
                  <span className="text-xs font-bold text-slate-700 block mb-1.5">组成与剂量：</span>
                  <div className="flex flex-wrap gap-2">
                    {f.composition.map((herb, idx) => (
                      <span key={idx} className="bg-slate-100 text-slate-800 text-xs px-2.5 py-1 rounded-lg font-medium border border-slate-200">
                        {herb.name} <strong className="text-emerald-700 ml-1">{herb.dosage}</strong>
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
