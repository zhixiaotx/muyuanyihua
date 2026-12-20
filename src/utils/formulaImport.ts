import { FormulaTemplate, Herb } from '../types';

export const decodeTextBuffer = (buffer: ArrayBuffer): string => {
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

export const compressFormulaImageFile = (file: File): Promise<string> =>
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

export const parseHerbComposition = (raw: string | Herb[] | undefined): Herb[] => {
  if (Array.isArray(raw)) {
    return raw
      .map((item) => {
        if (!item || typeof item !== 'object') return null;
        const name = String(item.name || '').trim();
        if (!name) return null;
        const dosage = String(item.dosage || '').trim();
        const note = item.note ? String(item.note).trim() : undefined;
        return { name, dosage, ...(note ? { note } : {}) };
      })
      .filter((h): h is Herb => Boolean(h));
  }
  const text = String(raw || '').trim();
  if (!text || text === '无') return [];
  const primaryTokens = text
    .split(/[,，;；、\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const herbTokenRegex =
    /[^\s()（）]+(?:\s*\d+(?:\.\d+)?\s*(?:g|克|钱|两|枚|片|根|个|支|只|粒|丸|包|ml|mL|升|合|株|节|寸|分)|\d+(?:\.\d+)?\s*(?:g|克|钱|两|枚|片|根|个|支|只|粒|丸|包|ml|mL|升|合|株|节|寸|分))(?:\s*[（(][^()（）]+[）)])?/g;

  const tokens = primaryTokens.flatMap((token) => {
    const matches = token.match(herbTokenRegex);
    if (matches && matches.length >= 2) {
      return matches.map((m) => m.trim());
    }
    return [token];
  });

  return tokens
    .map((token) => {
      const noteMatch = token.match(/[（(]([^()（）]+)[）)]\s*$/);
      const note = noteMatch ? noteMatch[1].trim() : undefined;
      const core = noteMatch ? token.slice(0, noteMatch.index).trim() : token;

      const spaceMatch = core.match(/^([^\s]+)\s+(.+)$/);
      if (spaceMatch) {
        return {
          name: spaceMatch[1].trim(),
          dosage: spaceMatch[2].trim(),
          ...(note ? { note } : {}),
        };
      }

      const unitMatch = core.match(/^([^\d]+?)(\d+(?:\.\d+)?\s*(?:g|克|钱|两|枚|片|根|个|支|只|粒|丸|包|ml|mL|升|合|株|节|寸|分)?.*)$/);
      if (unitMatch) {
        return {
          name: unitMatch[1].trim(),
          dosage: unitMatch[2].trim(),
          ...(note ? { note } : {}),
        };
      }

      return { name: core, dosage: '', ...(note ? { note } : {}) };
    })
    .filter((h) => Boolean(h.name));
};

export const formatCompositionText = (composition: Herb[]): string =>
  composition
    .map((h) => {
      const parts = [h.name];
      if (h.dosage) parts.push(h.dosage);
      return `${parts.join(' ')}${h.note ? `(${h.note})` : ''}`;
    })
    .join('，');

export const formatFormulaForPrescription = (f: FormulaTemplate): string => {
  const lines: string[] = [`${f.name}（7剂）`];
  if (f.composition.length > 0) {
    lines.push(formatCompositionText(f.composition));
  } else if (f.rawDosage) {
    lines.push(f.rawDosage);
  } else if (f.indication) {
    lines.push(f.indication);
  }
  if (f.usage) {
    lines.push(`用法：${f.usage}`);
  }
  return lines.join('\n');
};

export const normalizeFormulaTemplate = (
  raw: Record<string, unknown> | Partial<FormulaTemplate>,
  fallbackIndex = 0
): FormulaTemplate => {
  const now = Date.now();
  const obj = raw as Record<string, unknown>;
  const name = String(obj.name || obj['方名'] || obj['方剂名称'] || '').trim() || `自拟方_${fallbackIndex + 1}`;
  const idRaw = String(obj.id || obj['方剂ID'] || '').trim();
  const id = idRaw || `cf-${now}-${fallbackIndex}-${Math.random().toString(36).slice(2, 6)}`;
  const category = String(obj.category || obj['分类'] || obj['方剂分类'] || '自拟方').trim() || '自拟方';
  const source = String(obj.source || obj['来源'] || obj['方剂来源'] || '自拟/导入').trim() || '自拟/导入';

  const rawComp = obj.composition ?? obj['组成'] ?? obj['方剂组成'] ?? obj.herbs ?? obj['药味'];
  const composition = parseHerbComposition(
    Array.isArray(rawComp) ? (rawComp as Herb[]) : rawComp ? String(rawComp) : ''
  );

  const indication = String(obj.indication || obj['主治'] || obj['方剂主治'] || obj['功效'] || obj['主治与方歌'] || '').trim();
  const usage = String(obj.usage || obj['用法'] || obj['方剂用法'] || obj['煎服法'] || '').trim();
  const contraindication = String(obj.contraindication || obj['禁忌'] || obj['方剂禁忌'] || '').trim();
  const originalText = String(obj.originalText || obj['原文'] || obj['备注'] || '').trim();
  const rawDosage = String(obj.rawDosage || obj['原方剂量'] || '').trim();
  const modernDosage = String(obj.modernDosage || obj['现代折算剂量'] || '').trim();

  let images: string[] = [];
  if (Array.isArray(obj.images)) {
    images = obj.images.filter((item): item is string => typeof item === 'string' && item.startsWith('data:image/'));
  } else if (typeof obj.images === 'string' && obj.images.trim()) {
    images = obj.images.match(/data:image\/[a-zA-Z0-9+.-]+;base64,[A-Za-z0-9+/=]+/g) || [];
  }
  const uniqueImages = Array.from(new Set(images));

  const createdAt = typeof obj.createdAt === 'number' && obj.createdAt > 0 ? obj.createdAt : now;
  const updatedAt = typeof obj.updatedAt === 'number' && obj.updatedAt > 0 ? obj.updatedAt : createdAt;

  return {
    id,
    name,
    category,
    source,
    composition,
    indication,
    ...(rawDosage ? { rawDosage } : {}),
    ...(modernDosage ? { modernDosage } : {}),
    ...(usage ? { usage } : {}),
    ...(contraindication ? { contraindication } : {}),
    ...(originalText ? { originalText } : {}),
    ...(uniqueImages.length > 0 ? { images: uniqueImages } : {}),
    isCustom: true,
    createdAt,
    updatedAt,
  };
};

const extractFormulaArrayFromParsedJson = (parsed: unknown): FormulaTemplate[] => {
  if (!parsed) return [];
  if (Array.isArray(parsed)) {
    return parsed
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .map((item, idx) => normalizeFormulaTemplate(item, idx));
  }
  if (typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.customFormulas)) {
      return extractFormulaArrayFromParsedJson(obj.customFormulas);
    }
    if (Array.isArray(obj.formulas)) {
      return extractFormulaArrayFromParsedJson(obj.formulas);
    }
    if (obj.name || obj['方名'] || obj['方剂名称']) {
      return [normalizeFormulaTemplate(obj, 0)];
    }
  }
  return [];
};

const isLikelyHerbLine = (line: string): boolean => {
  const clean = line.trim();
  if (!clean) return false;
  if (/^\s*[\u4e00-\u9fa5]+\s*\d+(?:\.\d+)?\s*(?:g|克|钱|两|枚|片|根|个|ml|mL|升|合)/.test(clean)) {
    return true;
  }
  const parts = clean.split(/[,，;；、]+/).filter(Boolean);
  if (parts.length >= 2) {
    const matched = parts.filter((p) => /\d+\s*(?:g|克|钱|两|枚|片)/.test(p)).length;
    return matched >= Math.max(1, Math.floor(parts.length / 2));
  }
  return false;
};

const parseSingleFormulaTextBlock = (
  blockText: string,
  fallbackName: string,
  idx: number
): FormulaTemplate | null => {
  const imgMatches = blockText.match(/data:image\/[a-zA-Z0-9+.-]+;base64,[A-Za-z0-9+/=]+/g) || [];
  const uniqueImgs = Array.from(new Set(imgMatches));

  const lines = blockText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !/^\[FORMULA_IMAGE\]/i.test(l) && !/^data:image\//.test(l) && !/^[=\-]{6,}$/.test(l));

  if (lines.length === 0 && uniqueImgs.length === 0) return null;

  let name = '';
  let category = '自拟方';
  let source = '自拟/导入';
  let compositionRaw = '';
  const indicationLines: string[] = [];
  let usage = '';
  let contraindication = '';
  let rawDosage = '';
  let originalText = '';
  let activeField: 'none' | 'composition' | 'indication' | 'usage' | 'contraindication' | 'originalText' = 'none';

  for (const rawLine of lines) {
    const line = rawLine.replace(/^\[自拟方剂\]\s*/, '').trim();
    if (!line) continue;

    // Header line with bracketed tags: 【方名】桂枝汤（解表剂 · 伤寒论）
    const bracketMatch = line.match(/^【([^】]+)】\s*(.*)$/);
    if (bracketMatch) {
      const label = bracketMatch[1].trim();
      const val = bracketMatch[2].trim();
      if (label.includes('方名')) {
        const metaMatch = val.match(/^(.+?)[（(]([^）)·]+)(?:[·・|｜]([^）)]+))?[）)]$/);
        if (metaMatch) {
          name = metaMatch[1].trim();
          if (metaMatch[2]?.trim()) category = metaMatch[2].trim();
          if (metaMatch[3]?.trim()) source = metaMatch[3].trim();
        } else {
          name = val;
        }
        activeField = 'none';
        continue;
      }
      if (label.includes('分类')) { category = val || category; activeField = 'none'; continue; }
      if (label.includes('来源') || label.includes('出处')) { source = val || source; activeField = 'none'; continue; }
      if (label.includes('组成') || label.includes('药味') || label.includes('处方')) {
        compositionRaw = compositionRaw ? `${compositionRaw}，${val}` : val;
        activeField = 'composition';
        continue;
      }
      if (label.includes('原方剂量')) { rawDosage = val; activeField = 'none'; continue; }
      if (label.includes('主治') || label.includes('功效') || label.includes('方歌')) {
        if (val) indicationLines.push(val);
        activeField = 'indication';
        continue;
      }
      if (label.includes('用法') || label.includes('煎服')) { usage = usage ? `${usage}\n${val}` : val; activeField = 'usage'; continue; }
      if (label.includes('禁忌') || label.includes('注意')) { contraindication = contraindication ? `${contraindication}\n${val}` : val; activeField = 'contraindication'; continue; }
      if (label.includes('原文') || label.includes('备注')) { originalText = originalText ? `${originalText}\n${val}` : val; activeField = 'originalText'; continue; }
    }

    // Pipe-separated metadata line: 方名: xxx | 分类: xxx | 来源: xxx
    if (line.includes('|') || line.includes('｜')) {
      const segs = line.split(/[|｜]/).map((s) => s.trim()).filter(Boolean);
      let handledPipe = false;
      for (const seg of segs) {
        const kv = seg.match(/^([^:：]+)[：:]\s*(.*)$/);
        if (!kv) continue;
        const k = kv[1].trim();
        const v = kv[2].trim();
        if (k === '方名' || k === '方剂名称') { name = v; handledPipe = true; }
        else if (k === '分类' || k === '方剂分类') { category = v || category; handledPipe = true; }
        else if (k === '来源' || k === '出处' || k === '方剂来源') { source = v || source; handledPipe = true; }
      }
      if (handledPipe) {
        activeField = 'none';
        continue;
      }
    }

    const kvMatch = line.match(/^(方名|方剂名称|分类|方剂分类|来源|出处|方剂来源|组成|药味|处方|原方剂量|主治|主治与方歌|功效|用法|煎服法|禁忌|注意事项|原文|备注)[：:]\s*(.*)$/);
    if (kvMatch) {
      const label = kvMatch[1];
      const val = kvMatch[2].trim();
      if (label === '方名' || label === '方剂名称') { name = val; activeField = 'none'; }
      else if (label === '分类' || label === '方剂分类') { category = val || category; activeField = 'none'; }
      else if (label === '来源' || label === '出处' || label === '方剂来源') { source = val || source; activeField = 'none'; }
      else if (label === '组成' || label === '药味' || label === '处方') {
        compositionRaw = compositionRaw ? `${compositionRaw}，${val}` : val;
        activeField = 'composition';
      } else if (label === '原方剂量') { rawDosage = val; activeField = 'none'; }
      else if (label === '主治' || label === '主治与方歌' || label === '功效') {
        if (val) indicationLines.push(val);
        activeField = 'indication';
      } else if (label === '用法' || label === '煎服法') {
        usage = usage ? `${usage}\n${val}` : val;
        activeField = 'usage';
      } else if (label === '禁忌' || label === '注意事项') {
        contraindication = contraindication ? `${contraindication}\n${val}` : val;
        activeField = 'contraindication';
      } else if (label === '原文' || label === '备注') {
        originalText = originalText ? `${originalText}\n${val}` : val;
        activeField = 'originalText';
      }
      continue;
    }

    if (activeField === 'composition') {
      compositionRaw = compositionRaw ? `${compositionRaw}，${line}` : line;
    } else if (activeField === 'usage') {
      usage = usage ? `${usage}\n${line}` : line;
    } else if (activeField === 'contraindication') {
      contraindication = contraindication ? `${contraindication}\n${line}` : line;
    } else if (activeField === 'originalText') {
      originalText = originalText ? `${originalText}\n${line}` : line;
    } else if (activeField === 'indication') {
      indicationLines.push(line);
    } else if (!name) {
      name = line.replace(/[（(]\d+\s*剂[）)]$/, '').trim();
    } else if (!compositionRaw && isLikelyHerbLine(line)) {
      compositionRaw = line;
    } else {
      indicationLines.push(line);
    }
  }

  return normalizeFormulaTemplate(
    {
      name: name || fallbackName || `自拟方_${idx + 1}`,
      category,
      source,
      composition: parseHerbComposition(compositionRaw),
      indication: indicationLines.join('\n'),
      rawDosage,
      usage,
      contraindication,
      originalText,
      images: uniqueImgs,
    },
    idx
  );
};

export const parseFormulaFileContent = (rawText: string, fileName = ''): FormulaTemplate[] => {
  const text = rawText.replace(/^\uFEFF/, '').trim();
  if (!text) return [];
  const baseName = fileName ? fileName.replace(/\.[^.]+$/, '').trim() : '';

  // 1. Direct JSON (single formula, array, or wrapped object)
  if (text.startsWith('{') || text.startsWith('[')) {
    try {
      const parsed = JSON.parse(text);
      const fromJson = extractFormulaArrayFromParsedJson(parsed);
      if (fromJson.length > 0) return fromJson;
    } catch {
      // fall through to TXT parser
    }
  }

  // 2. Embedded lossless JSON block inside TXT/MD
  const embeddedMatch = text.match(
    /<!--MUYUAN_FORMULAS_JSON_START(?:-->)?\s*([\s\S]*?)\s*(?:<!--)?MUYUAN_FORMULAS_JSON_END-->/
  );
  if (embeddedMatch?.[1]) {
    try {
      const parsed = JSON.parse(embeddedMatch[1]);
      const fromEmbedded = extractFormulaArrayFromParsedJson(parsed);
      if (fromEmbedded.length > 0) return fromEmbedded;
    } catch {
      // fall through
    }
  }

  // 3. Structured multi-formula TXT (split by [自拟方剂], 【方名】, or horizontal dividers)
  let blocks: string[] = [];
  if (text.includes('[自拟方剂]')) {
    blocks = text
      .split(/(?=\[自拟方剂\])/)
      .filter((b) => b.includes('[自拟方剂]'))
      .flatMap((b) => b.split(/\r?\n[-=]{3,}\r?\n/))
      .filter((b) => b.trim());
  } else if ((text.match(/【方名】/g) || []).length > 1) {
    blocks = text
      .split(/(?=【方名】)/)
      .filter((b) => b.trim())
      .flatMap((b) => b.split(/\r?\n[-=]{3,}\r?\n/))
      .filter((b) => b.trim());
  } else if (/^-{3,}|^={3,}/m.test(text)) {
    blocks = text.split(/\r?\n[-=]{3,}\r?\n/).filter((b) => b.trim());
  } else {
    blocks = [text];
  }

  return blocks
    .map((block, idx) =>
      parseSingleFormulaTextBlock(block, blocks.length === 1 ? baseName : `${baseName || '自拟方'}_${idx + 1}`, idx)
    )
    .filter((f): f is FormulaTemplate => Boolean(f));
};

export const countFormulaImages = (formulas?: FormulaTemplate[]): number =>
  (formulas || []).reduce((sum, f) => sum + (f.images?.length || 0), 0);
