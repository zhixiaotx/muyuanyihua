import * as XLSX from 'xlsx';
import JSZip from 'jszip';
import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  HeadingLevel,
  ImageRun,
  BorderStyle,
  ShadingType,
} from 'docx';
import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { invoke, isTauri } from '@tauri-apps/api/core';
import { FormulaTemplate, Patient, VisitRecord } from '../types';
import {
  decryptBlobWithPassphrase,
  encryptBytesWithPassphrase,
  isEncryptedBinaryBlob,
} from './hashUtil';
import {
  countFormulaImages,
  formatCompositionText,
  normalizeFormulaTemplate,
  parseFormulaFileContent,
  parseHerbComposition,
} from './formulaImport';

export interface ParsedImportResult {
  mode: 'structured' | 'single_note';
  patients: Patient[];
  visits: VisitRecord[];
  customFormulas?: FormulaTemplate[];
  imageCount: number;
  sourceFormat: string;
  zipVerification?: {
    verifiedAssetCount: number;
    corruptedAssetCount: number;
    missingAssetCount?: number;
    migratedFromVersion?: number;
    encrypted?: boolean;
  };
}

const normalizeImportedFormulas = (raw: unknown): FormulaTemplate[] => {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => normalizeFormulaTemplate(item, idx));
};

const pad2 = (n: number) => String(n).padStart(2, '0');

const getDateStamp = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
};

const getDateTimeStamp = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}-${pad2(d.getMinutes())}-${pad2(d.getSeconds())}`;
};

export interface ExportedFilePayload {
  blob: Blob;
  filename: string;
  mimeType: string;
  sizeLabel: string;
  isText: boolean;
  nativeUri?: string;
  cacheUri?: string;
  savedLocation?: string;
  nativeError?: string;
  nativeSavePromise?: Promise<ExportedFilePayload>;
}

const formatByteSize = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

const isTextExportFilename = (filename: string): boolean =>
  /\.(json|txt|md|csv|html|htm)$/i.test(filename);

const blobToBase64 = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const res = reader.result as string;
      const commaIdx = res.indexOf(',');
      resolve(commaIdx >= 0 ? res.slice(commaIdx + 1) : res);
    };
    reader.onerror = () => reject(reader.error || new Error('读取导出文件流失败'));
    reader.readAsDataURL(blob);
  });

const saveBlobToNativeDevice = async (
  blob: Blob,
  filename: string
): Promise<{ nativeUri?: string; cacheUri?: string; savedLocation?: string; nativeError?: string }> => {
  const safeName = filename.replace(/[\\/:*?"<>|]/g, '_');
  try {
    const base64Data = await blobToBase64(blob);
    let cacheUri: string | undefined;
    let nativeUri: string | undefined;
    let savedLocation: string | undefined;

    // 1. Write to Cache first (zero permission required on Android 7-15, guaranteed Share.share compatibility)
    try {
      const cacheRes = await Filesystem.writeFile({
        path: `exports/${safeName}`,
        data: base64Data,
        directory: Directory.Cache,
        recursive: true,
      });
      cacheUri = cacheRes.uri;
    } catch (cacheErr) {
      console.warn('Cache write failed:', cacheErr);
    }

    // 2. Write to public Documents/沐源医话 folder so user sees exported JSON/TXT/MD/DOC/XLSX/CSV/HTML in File Manager
    try {
      const perm = await Filesystem.checkPermissions();
      if (perm.publicStorage !== 'granted') {
        await Filesystem.requestPermissions().catch(() => null);
      }
      const docRes = await Filesystem.writeFile({
        path: `沐源医话/${safeName}`,
        data: base64Data,
        directory: Directory.Documents,
        recursive: true,
      });
      nativeUri = docRes.uri;
      savedLocation = `手机「文档 (Documents) / 沐源医话 / ${safeName}」`;
    } catch {
      // Fallback to app private Data directory on restricted older Android ROMs
      try {
        const dataRes = await Filesystem.writeFile({
          path: `沐源医话/${safeName}`,
          data: base64Data,
          directory: Directory.Data,
          recursive: true,
        });
        nativeUri = dataRes.uri;
        savedLocation = `应用文档目录 / 沐源医话 / ${safeName}（建议点下方“系统分享”转发或另存）`;
      } catch (dataErr) {
        console.warn('Data directory write failed:', dataErr);
      }
    }

    return {
      nativeUri: nativeUri || cacheUri,
      cacheUri: cacheUri || nativeUri,
      savedLocation:
        savedLocation || (cacheUri ? `已缓存至临时分享区：${safeName}，请点下方系统分享保存` : undefined),
    };
  } catch (err) {
    return {
      nativeError: err instanceof Error ? err.message : '安卓原生文件写入失败',
    };
  }
};

const saveBlobToTauriUserDir = async (
  blob: Blob,
  filename: string
): Promise<{ nativeUri?: string; savedLocation?: string; nativeError?: string }> => {
  const safeName = filename.replace(/[\\/:*?"<>|]/g, '_');
  try {
    const base64Data = await blobToBase64(blob);
    const savedPath = await invoke<string>('export_save_to_user_dir', {
      filename: safeName,
      bytesB64: base64Data,
    });
    return {
      nativeUri: savedPath,
      savedLocation: `本机目录「${savedPath}」`,
    };
  } catch (err) {
    return {
      nativeError: err instanceof Error ? err.message : '桌面/安卓原生目录保存失败',
    };
  }
};

export const ensureNativeSaved = async (
  payload: ExportedFilePayload
): Promise<ExportedFilePayload> => {
  if (payload.nativeSavePromise) {
    return payload.nativeSavePromise;
  }
  return payload;
};

export const triggerDownload = (blob: Blob, filename: string): ExportedFilePayload => {
  const mimeType = blob.type || 'application/octet-stream';
  const payload: ExportedFilePayload = {
    blob,
    filename,
    mimeType,
    sizeLabel: formatByteSize(blob.size),
    isText: isTextExportFilename(filename),
  };

  let tauriEnv = false;
  try {
    tauriEnv = isTauri();
  } catch {
    tauriEnv = false;
  }

  if (tauriEnv) {
    payload.nativeSavePromise = saveBlobToTauriUserDir(blob, filename).then((res) => {
      payload.nativeUri = res.nativeUri;
      payload.savedLocation = res.savedLocation;
      payload.nativeError = res.nativeError;
      return payload;
    });
    return payload;
  }

  if (Capacitor.isNativePlatform()) {
    payload.nativeSavePromise = saveBlobToNativeDevice(blob, filename).then((res) => {
      payload.nativeUri = res.nativeUri;
      payload.cacheUri = res.cacheUri;
      payload.savedLocation = res.savedLocation;
      payload.nativeError = res.nativeError;
      return payload;
    });
    return payload;
  }

  try {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.rel = 'noopener';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    // Keep anchor & Blob URL alive for 60s so iOS Safari / Android Chrome / WebViews never abort before saving
    window.setTimeout(() => {
      if (a.parentNode) {
        a.parentNode.removeChild(a);
      }
      URL.revokeObjectURL(url);
    }, 60000);
  } catch (err) {
    console.error('triggerDownload failed:', err);
  }

  return payload;
};

export const redownloadExportedFile = async (
  payload: ExportedFilePayload
): Promise<ExportedFilePayload> => {
  let tauriEnv = false;
  try {
    tauriEnv = isTauri();
  } catch {
    tauriEnv = false;
  }
  if (tauriEnv || Capacitor.isNativePlatform()) {
    const updated = await ensureNativeSaved(triggerDownload(payload.blob, payload.filename));
    return updated;
  }
  return triggerDownload(payload.blob, payload.filename);
};

export const shareExportedFile = async (
  payload: ExportedFilePayload
): Promise<'shared' | 'aborted' | 'unsupported'> => {
  if (Capacitor.isNativePlatform()) {
    try {
      const saved = await ensureNativeSaved(payload);
      const shareUri = saved.cacheUri || saved.nativeUri;
      if (shareUri) {
        await Share.share({
          title: saved.filename,
          text: `沐源医话导出档案：${saved.filename}`,
          files: [shareUri],
          dialogTitle: '分享或另存到微信 / WPS / 文件管理',
        });
        return 'shared';
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '';
      if (/cancel/i.test(msg)) {
        return 'aborted';
      }
      // Fallback to sharing URL or text below
      if (payload.cacheUri || payload.nativeUri) {
        try {
          await Share.share({
            title: payload.filename,
            url: payload.cacheUri || payload.nativeUri,
            dialogTitle: '分享或另存导出文件',
          });
          return 'shared';
        } catch {
          // continue
        }
      }
    }
  }

  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
    return 'unsupported';
  }

  const candidateTypes = Array.from(
    new Set(
      [
        payload.mimeType || payload.blob.type,
        payload.isText ? 'text/plain;charset=utf-8' : '',
        'application/octet-stream',
      ].filter(Boolean)
    )
  );

  try {
    if (typeof navigator.canShare === 'function') {
      for (const mime of candidateTypes) {
        const file = new File([payload.blob], payload.filename, { type: mime });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({
            title: payload.filename,
            files: [file],
          });
          return 'shared';
        }
      }
    }

    if (payload.isText) {
      const text = await payload.blob.text();
      await navigator.share({
        title: payload.filename,
        text: text.slice(0, 60000),
      });
      return 'shared';
    }

    return 'unsupported';
  } catch (err: unknown) {
    if (err instanceof Error && err.name === 'AbortError') {
      return 'aborted';
    }
    return 'unsupported';
  }
};

export const copyExportedText = async (payload: ExportedFilePayload): Promise<boolean> => {
  if (!payload.isText) return false;
  try {
    const text = await payload.blob.text();
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
};

// Escape HTML entities safely
const escapeHtml = (str: string) =>
  String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const getExportPrefix = (filePrefix?: string) => {
  const cleaned = (filePrefix || '').trim().replace(/[\\/:*?"<>|]/g, '_');
  return cleaned ? `沐源医话_${cleaned}` : '沐源医话';
};

export interface CleanExportVisitRecord {
  id: string;
  patientId: string;
  patientName: string;
  date: string;
  visitType: '初诊' | '复诊';
  examRecord: string;
  prescriptionRecord: string;
  advice?: string;
  sectionImages: {
    exam: string[];
    prescription: string[];
  };
  createdAt?: number;
  updatedAt?: number;
}

const splitPrescriptionAndAdvice = (
  rawText: string,
  explicitAdvice?: string
): { prescription: string; advice: string } => {
  const cleanedExplicit = cleanDummyValue(explicitAdvice, ['无']);
  const text = (rawText || '').trim();
  if (!text) {
    return { prescription: '', advice: cleanedExplicit };
  }
  if (cleanedExplicit) {
    return { prescription: text, advice: cleanedExplicit };
  }
  const match = text.match(/(?:^|\n)\s*患者备注[：:]\s*([\s\S]*)$/);
  if (match) {
    const rxPart = text.slice(0, match.index ?? 0).trim();
    const advicePart = cleanDummyValue(match[1], ['无']);
    return { prescription: rxPart, advice: advicePart };
  }
  return { prescription: text, advice: '' };
};

const getVisitSectionImages = (
  v: Partial<VisitRecord> & { sectionImages?: { exam?: string[]; diagnosis?: string[]; prescription?: string[] } }
): { exam: string[]; prescription: string[]; all: string[] } => {
  const examRaw = [
    ...(v.sectionImages?.exam || []),
    ...(v.sectionImages?.diagnosis || []),
  ].filter(Boolean);
  const rxRaw = (v.sectionImages?.prescription || []).filter(Boolean);
  const examSet = new Set(examRaw);
  const rxSet = new Set(rxRaw);
  const uncategorized = (v.images || []).filter((img) => img && !examSet.has(img) && !rxSet.has(img));
  const exam = Array.from(new Set([...examRaw, ...uncategorized]));
  const prescription = Array.from(rxSet);
  const all = Array.from(new Set([...exam, ...prescription]));
  return { exam, prescription, all };
};

const cleanDummyValue = (val: string | undefined, dummies: string[]): string => {
  const trimmed = (val || '').trim();
  if (!trimmed || dummies.includes(trimmed)) return '';
  return trimmed;
};

const stripSectionNumberPrefix = (text: string): string =>
  text
    .replace(/^(?:\d+[.、]\s*)(?=(?:患者档案|患者信息|诊疗记录|处方用药与医嘱))/gm, '')
    .trim();

const cleanLegacyExamText = (raw: string): string => {
  const text = stripSectionNumberPrefix(raw);
  if (!text) return '';
  const cleanedLines = text
    .split('\n')
    .filter((line) => {
      const l = line.trim();
      if (!l) return true;
      if (/^望诊[：:]\s*面色\s*无[，,]\s*神态\s*无[，,]\s*舌质\s*无[，,]\s*(?:舌?苔\s*无)?$/i.test(l)) return false;
      if (/^闻诊[：:]\s*语音\s*无[，,]\s*呼吸\s*无$/i.test(l)) return false;
      if (/^切诊[：:]\s*脉象\s*无[，,]\s*腹诊\s*无$/i.test(l)) return false;
      if (/^中医诊断[：:]\s*详见病历记录[（(]\s*[）)]$/i.test(l)) return false;
      return true;
    });
  const joined = cleanedLines.join('\n').trim();
  if (joined === '无' || joined === '暂无' || joined === '详见导入内容') return '';
  return joined;
};

const cleanLegacyPrescriptionText = (raw: string): string => {
  const text = stripSectionNumberPrefix(raw);
  if (!text) return '';
  const cleanedLines = text
    .split('\n')
    .filter((line) => {
      const l = line.trim();
      if (!l) return true;
      if (/^(?:处方[：:]\s*)?自拟方(?:（\d+剂）|\(\d+剂\))?$/i.test(l)) return false;
      if (/^药味组成[：:]?\s*$/i.test(l)) return false;
      if (/^煎服法[：:]\s*水煎服(?:\s*[｜|]\s*医嘱[：:]?\s*)?$/i.test(l)) return false;
      return true;
    });
  const joined = cleanedLines.join('\n').trim();
  if (joined === '无' || joined === '暂无') return '';
  return joined;
};

export const normalizeVisitRecord = (raw: VisitRecord | CleanExportVisitRecord | Record<string, unknown>): VisitRecord => {
  const obj = raw as Record<string, unknown>;
  const secImgObj = (obj.sectionImages || {}) as {
    exam?: string[];
    diagnosis?: string[];
    prescription?: string[];
  };
  const imgs = getVisitSectionImages({
    images: Array.isArray(obj.images) ? (obj.images as string[]) : [],
    sectionImages: secImgObj,
  });

  // Clean 3-div format (examRecord / prescriptionRecord)
  if ('examRecord' in obj || 'prescriptionRecord' in obj) {
    const examRecord = cleanLegacyExamText(String(obj.examRecord || ''));
    const rawRxRecord = cleanLegacyPrescriptionText(String(obj.prescriptionRecord || ''));
    const splitRx = splitPrescriptionAndAdvice(
      rawRxRecord,
      typeof obj.advice === 'string' ? obj.advice : ''
    );
    return {
      id: String(obj.id || `v-${Date.now()}`),
      patientId: String(obj.patientId || ''),
      patientName: String(obj.patientName || ''),
      date: String(obj.date || ''),
      visitType: obj.visitType === '初诊' ? '初诊' : '复诊',
      wangZhen: { complexion: '', spirit: '', tongueBody: '', tongueCoat: '' },
      wenZhen: { voice: '', breath: '' },
      wenZhenInquiry: {
        chiefComplaint: '',
        presentIllness: examRecord,
        coldHeat: '',
        sweat: '',
        headBody: '',
        dietDigest: '',
        sleep: '',
        stoolsUrine: '',
      },
      qieZhen: { pulse: '' },
      diagnosis: '',
      syndrome: '',
      pathogenesis: '',
      formulaName: '',
      herbs: [],
      dosesCount: 0,
      usage: '',
      advice: splitRx.advice,
      images: imgs.all,
      sectionImages: {
        exam: imgs.exam,
        prescription: imgs.prescription,
      },
      customContent: splitRx.prescription,
      createdAt: typeof obj.createdAt === 'number' ? obj.createdAt : undefined,
      updatedAt: typeof obj.updatedAt === 'number' ? obj.updatedAt : undefined,
    };
  }

  // Legacy VisitRecord cleanup: strip auto-generated dummy defaults
  const v = raw as VisitRecord;
  const presentIllness = cleanLegacyExamText(
    cleanDummyValue(v.wenZhenInquiry?.presentIllness, ['无', '暂无', '详见导入内容'])
  );
  const chiefRaw = cleanDummyValue(v.wenZhenInquiry?.chiefComplaint, ['无', '详见附图', '详见导入内容']);
  const chiefComplaint =
    presentIllness && (chiefRaw === presentIllness || presentIllness.includes(chiefRaw))
      ? ''
      : chiefRaw;

  const hasHerbs = Array.isArray(v.herbs) && v.herbs.length > 0;
  const customContent = cleanLegacyPrescriptionText(v.customContent || '');
  const cleanDiagnosis = cleanDummyValue(v.diagnosis, ['详见病历记录', '中医杂病', '无']);
  const cleanFormulaName =
    customContent && !hasHerbs
      ? ''
      : cleanDummyValue(v.formulaName, ['自拟方', '详见处方图片', '无']);
  const cleanUsage =
    !hasHerbs && (v.usage || '').trim() === '水煎服'
      ? ''
      : cleanDummyValue(v.usage, ['无']);
  const cleanDosesCount = cleanFormulaName || hasHerbs ? v.dosesCount || 0 : 0;

  return {
    ...v,
    wangZhen: {
      complexion: cleanDummyValue(v.wangZhen?.complexion, ['无']),
      spirit: cleanDummyValue(v.wangZhen?.spirit, ['无']),
      tongueBody: cleanDummyValue(v.wangZhen?.tongueBody, ['无']),
      tongueCoat: cleanDummyValue(v.wangZhen?.tongueCoat, ['无']),
      ...(v.wangZhen?.sublingual ? { sublingual: cleanDummyValue(v.wangZhen.sublingual, ['无']) } : {}),
      ...(v.wangZhen?.other ? { other: cleanDummyValue(v.wangZhen.other, ['无']) } : {}),
      ...(v.wangZhen?.customNote ? { customNote: v.wangZhen.customNote.trim() } : {}),
    },
    wenZhen: {
      voice: cleanDummyValue(v.wenZhen?.voice, ['无']),
      breath: cleanDummyValue(v.wenZhen?.breath, ['无']),
      ...(v.wenZhen?.odor ? { odor: cleanDummyValue(v.wenZhen.odor, ['无']) } : {}),
      ...(v.wenZhen?.customNote ? { customNote: v.wenZhen.customNote.trim() } : {}),
    },
    wenZhenInquiry: {
      chiefComplaint,
      presentIllness,
      coldHeat: cleanDummyValue(v.wenZhenInquiry?.coldHeat, ['无']),
      sweat: cleanDummyValue(v.wenZhenInquiry?.sweat, ['无']),
      headBody: cleanDummyValue(v.wenZhenInquiry?.headBody, ['无']),
      dietDigest: cleanDummyValue(v.wenZhenInquiry?.dietDigest, ['无']),
      sleep: cleanDummyValue(v.wenZhenInquiry?.sleep, ['无']),
      stoolsUrine: cleanDummyValue(v.wenZhenInquiry?.stoolsUrine, ['无']),
      ...(v.wenZhenInquiry?.women ? { women: v.wenZhenInquiry.women.trim() } : {}),
      ...(v.wenZhenInquiry?.customNote ? { customNote: v.wenZhenInquiry.customNote.trim() } : {}),
    },
    qieZhen: {
      pulse: cleanDummyValue(v.qieZhen?.pulse, ['无']),
      ...(v.qieZhen?.abdomen ? { abdomen: cleanDummyValue(v.qieZhen.abdomen, ['无']) } : {}),
      ...(v.qieZhen?.meridian ? { meridian: cleanDummyValue(v.qieZhen.meridian, ['无']) } : {}),
      ...(v.qieZhen?.customNote ? { customNote: v.qieZhen.customNote.trim() } : {}),
    },
    diagnosis: cleanDiagnosis,
    syndrome: cleanDummyValue(v.syndrome, ['无', '气血阴阳失调']),
    pathogenesis: cleanDummyValue(v.pathogenesis, ['无']),
    formulaName: cleanFormulaName,
    dosesCount: cleanDosesCount,
    usage: cleanUsage,
    advice: cleanDummyValue(v.advice, ['无']),
    customContent,
    images: imgs.all,
    sectionImages: {
      exam: imgs.exam,
      prescription: imgs.prescription,
    },
  };
};

export const getVisitExamSummaryText = (v: VisitRecord): string => {
  const parts: string[] = [];
  const presentIllness = cleanDummyValue(v.wenZhenInquiry?.presentIllness, ['无', '暂无', '详见导入内容']);
  const chiefComplaint = cleanDummyValue(v.wenZhenInquiry?.chiefComplaint, ['无', '详见附图', '详见导入内容']);

  if (presentIllness) {
    if (chiefComplaint && chiefComplaint !== presentIllness && !presentIllness.includes(chiefComplaint)) {
      parts.push(`主诉：${chiefComplaint}`);
    }
    parts.push(presentIllness);
  } else if (chiefComplaint) {
    parts.push(chiefComplaint);
  }

  const wang = [
    cleanDummyValue(v.wangZhen?.complexion, ['无']) && `面色 ${v.wangZhen.complexion.trim()}`,
    cleanDummyValue(v.wangZhen?.spirit, ['无']) && `神态 ${v.wangZhen.spirit.trim()}`,
    cleanDummyValue(v.wangZhen?.tongueBody, ['无']) && `舌质 ${v.wangZhen.tongueBody.trim()}`,
    cleanDummyValue(v.wangZhen?.tongueCoat, ['无']) && `舌苔 ${v.wangZhen.tongueCoat.trim()}`,
    v.wangZhen?.customNote?.trim(),
  ]
    .filter(Boolean)
    .join('，');
  if (wang) parts.push(`望诊：${wang}`);

  const wen = [
    cleanDummyValue(v.wenZhen?.voice, ['无']) && `语音 ${v.wenZhen.voice.trim()}`,
    cleanDummyValue(v.wenZhen?.breath, ['无']) && `呼吸 ${v.wenZhen.breath.trim()}`,
    v.wenZhen?.customNote?.trim(),
  ]
    .filter(Boolean)
    .join('，');
  if (wen) parts.push(`闻诊：${wen}`);

  const inqExtra = [
    cleanDummyValue(v.wenZhenInquiry?.coldHeat, ['无']) && `寒热 ${v.wenZhenInquiry.coldHeat.trim()}`,
    cleanDummyValue(v.wenZhenInquiry?.dietDigest, ['无']) && `饮食 ${v.wenZhenInquiry.dietDigest.trim()}`,
    cleanDummyValue(v.wenZhenInquiry?.sleep, ['无']) && `睡眠 ${v.wenZhenInquiry.sleep.trim()}`,
    v.wenZhenInquiry?.customNote?.trim(),
  ]
    .filter(Boolean)
    .join('，');
  if (inqExtra) parts.push(`问诊补充：${inqExtra}`);

  const qie = [
    cleanDummyValue(v.qieZhen?.pulse, ['无']) && `脉象 ${v.qieZhen.pulse.trim()}`,
    cleanDummyValue(v.qieZhen?.abdomen, ['无']) && `腹诊 ${v.qieZhen.abdomen?.trim()}`,
    v.qieZhen?.customNote?.trim(),
  ]
    .filter(Boolean)
    .join('，');
  if (qie) parts.push(`切诊：${qie}`);

  const combinedText = parts.join('\n');
  const diag = cleanDummyValue(v.diagnosis, ['详见病历记录', '中医杂病', '无']);
  const syn = cleanDummyValue(v.syndrome, ['无', '气血阴阳失调']);
  if (diag && !combinedText.includes(diag)) {
    parts.push(`诊断：${diag}${syn ? `（${syn}）` : ''}`);
  }
  const patho = cleanDummyValue(v.pathogenesis, ['无']);
  if (patho && !combinedText.includes(patho)) {
    parts.push(`病机分析：${patho}`);
  }
  return parts.join('\n').trim();
};

export const getVisitPrescriptionSummaryText = (
  v: VisitRecord,
  includeAdvice = true
): string => {
  const custom = (v.customContent || '').trim();
  const advice = cleanDummyValue(v.advice, ['无']);
  const hasHerbs = Array.isArray(v.herbs) && v.herbs.length > 0;
  if (custom && !hasHerbs) {
    if (includeAdvice && advice && !custom.includes(advice)) {
      return `${custom}\n患者备注：${advice}`;
    }
    return custom;
  }

  const parts: string[] = [];
  const formula = cleanDummyValue(v.formulaName, ['自拟方', '详见处方图片', '无']);
  if (formula) {
    parts.push(v.dosesCount > 0 ? `${formula}（${v.dosesCount}剂）` : formula);
  }
  if (hasHerbs) {
    parts.push(
      v.herbs.map((h) => `${h.name} ${h.dosage}${h.note ? `(${h.note})` : ''}`).join('；')
    );
  }
  const usage = cleanDummyValue(v.usage, ['无']);
  if (usage && (hasHerbs || formula || usage !== '水煎服')) {
    parts.push(`煎服法：${usage}`);
  }
  if (includeAdvice && advice) parts.push(`患者备注：${advice}`);
  if (custom && !parts.join('\n').includes(custom)) {
    parts.push(custom);
  }
  return parts.join('\n').trim();
};

export const toCleanExportVisit = (v: VisitRecord): CleanExportVisitRecord => {
  const imgs = getVisitSectionImages(v);
  const advice = cleanDummyValue(v.advice, ['无']);
  return {
    id: v.id,
    patientId: v.patientId,
    patientName: v.patientName,
    date: v.date,
    visitType: v.visitType,
    examRecord: getVisitExamSummaryText(v),
    prescriptionRecord: getVisitPrescriptionSummaryText(v, false),
    ...(advice ? { advice } : {}),
    sectionImages: {
      exam: imgs.exam,
      prescription: imgs.prescription,
    },
    ...(v.createdAt !== undefined ? { createdAt: v.createdAt } : {}),
    ...(v.updatedAt !== undefined ? { updatedAt: v.updatedAt } : {}),
  };
};

// 1. JSON Export (strictly 3-div schema + customFormulas without legacy four-diag / dummy prescription boilerplate)
export const exportToJson = (
  patients: Patient[],
  visits: VisitRecord[],
  filePrefix?: string,
  customFormulas: FormulaTemplate[] = []
): ExportedFilePayload => {
  const cleanVisits = visits.map(normalizeVisitRecord).map(toCleanExportVisit);
  const cleanFormulas = normalizeImportedFormulas(customFormulas);
  const data = {
    app: '沐源医话',
    version: '3.1',
    exportDate: new Date().toISOString(),
    patients,
    visits: cleanVisits,
    customFormulas: cleanFormulas,
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
  return triggerDownload(blob, `${getExportPrefix(filePrefix)}_完整备份_${getDateTimeStamp()}.json`);
};

// 1b. SQLite + Assets Unified ZIP Bundle Export (app.db + assets/<sha256>.ext + manifest.json, optional AES-256-GCM passphrase)
export const exportToSqliteZipBundle = async (
  filePrefix?: string,
  includeCustomFormulas = true,
  passphrase?: string
): Promise<ExportedFilePayload> => {
  const { storageApi } = await import('./storageApi');
  const rawBlob = await storageApi.exportZipBundle({ includeCustomFormulas });
  const cleanPass = (passphrase || '').trim();
  if (cleanPass) {
    const encryptedBlob = await encryptBytesWithPassphrase(
      new Uint8Array(await rawBlob.arrayBuffer()),
      cleanPass
    );
    return triggerDownload(
      encryptedBlob,
      `${getExportPrefix(filePrefix)}_SQLite加密混合包_${getDateTimeStamp()}.enc.zip`
    );
  }
  return triggerDownload(
    rawBlob,
    `${getExportPrefix(filePrefix)}_SQLite混合包_${getDateTimeStamp()}.zip`
  );
};

// 2. TXT Export (exports strictly the 3 form sections + customFormulas + lossless embedded clean JSON)
export const exportToTxt = (
  patients: Patient[],
  visits: VisitRecord[],
  filePrefix?: string,
  customFormulas: FormulaTemplate[] = []
): ExportedFilePayload => {
  const normalizedVisits = visits.map(normalizeVisitRecord);
  const cleanVisits = normalizedVisits.map(toCleanExportVisit);
  const cleanFormulas = normalizeImportedFormulas(customFormulas);
  let txt = `【沐源医话 - 中医电子医案完整导出（含诊疗图片与自拟方剂）】\n`;
  txt += `导出时间: ${new Date().toLocaleString()}\n`;
  txt += `患者总数: ${patients.length} 位 | 医案总数: ${cleanVisits.length} 诊 | 自拟/导入方剂: ${cleanFormulas.length} 首\n\n`;

  patients.forEach((p) => {
    txt += `==================================================\n`;
    txt += `[患者档案] 姓名: ${p.name} | 性别: ${p.gender} | 年龄: ${p.age}岁 | 电话: ${p.phone || '无'}\n`;
    txt += `标签: ${(p.tags || []).join(', ') || '无'} | 过敏史: ${p.allergies || '无'} | 住址: ${p.address || '无'} | 建档日期: ${p.firstVisitDate}\n`;
    const pVisits = normalizedVisits.filter((v) => v.patientId === p.id);
    txt += `就诊记录 (${pVisits.length}次):\n`;
    pVisits.forEach((v) => {
      const imgs = getVisitSectionImages(v);
      const examText = getVisitExamSummaryText(v) || '无';
      const rxText = getVisitPrescriptionSummaryText(v, false) || '无';
      const adviceText = cleanDummyValue(v.advice, ['无']);
      txt += `  [就诊记录] 就诊日期: ${v.date} | 类型: ${v.visitType} | 医案ID: ${v.id}\n`;
      txt += `  [诊疗记录]\n${examText
        .split('\n')
        .map((l) => `      ${l}`)
        .join('\n')}\n`;
      if (imgs.exam.length > 0) {
        txt += `      诊疗图片（舌苔照片/患者面象/病情/医院化验单/检查报告图片，共 ${imgs.exam.length} 张）:\n`;
        imgs.exam.forEach((img) => {
          txt += `      [EXAM_IMAGE]: ${img}\n`;
        });
      }
      txt += `  [处方用药与医嘱]\n${rxText
        .split('\n')
        .map((l) => `      ${l}`)
        .join('\n')}\n`;
      if (adviceText) {
        txt += `  [患者备注]\n${adviceText
          .split('\n')
          .map((l) => `      ${l}`)
          .join('\n')}\n`;
      }
      if (imgs.prescription.length > 0) {
        txt += `      处方图片（手写处方笺/药方拍照图片，共 ${imgs.prescription.length} 张）:\n`;
        imgs.prescription.forEach((img) => {
          txt += `      [RX_IMAGE]: ${img}\n`;
        });
      }
    });
    txt += `\n`;
  });

  if (cleanFormulas.length > 0) {
    txt += `==================================================\n`;
    txt += `【自拟与导入方剂库（共 ${cleanFormulas.length} 首）】\n`;
    cleanFormulas.forEach((f) => {
      txt += `[自拟方剂] 方名: ${f.name} | 分类: ${f.category} | 来源: ${f.source}\n`;
      if (f.composition.length > 0) txt += `组成: ${formatCompositionText(f.composition)}\n`;
      if (f.indication) txt += `主治: ${f.indication}\n`;
      if (f.usage) txt += `用法: ${f.usage}\n`;
      if (f.contraindication) txt += `禁忌: ${f.contraindication}\n`;
      if (f.originalText) txt += `原文: ${f.originalText}\n`;
      if (f.images && f.images.length > 0) {
        f.images.forEach((img) => {
          txt += `[FORMULA_IMAGE]: ${img}\n`;
        });
      }
      txt += `\n`;
    });
  }

  txt += `\n<!--MUYUAN_JSON_START\n${JSON.stringify({ patients, visits: cleanVisits, customFormulas: cleanFormulas })}\nMUYUAN_JSON_END-->\n`;

  const blob = new Blob([txt], { type: 'text/plain;charset=utf-8' });
  return triggerDownload(blob, `${getExportPrefix(filePrefix)}_医案文本含图_${getDateTimeStamp()}.txt`);
};

// 3. Markdown Export (.md, exports strictly the 3 form sections + customFormulas + Markdown base64 images + clean lossless JSON)
export const exportToMd = (
  patients: Patient[],
  visits: VisitRecord[],
  filePrefix?: string,
  customFormulas: FormulaTemplate[] = []
): ExportedFilePayload => {
  const normalizedVisits = visits.map(normalizeVisitRecord);
  const cleanVisits = normalizedVisits.map(toCleanExportVisit);
  const cleanFormulas = normalizeImportedFormulas(customFormulas);
  let md = `# 沐源医话 - 中医电子医案档案\n\n`;
  md += `> 导出时间: ${new Date().toLocaleString()} | 患者总数: ${patients.length} | 医案总数: ${cleanVisits.length} | 自拟/导入方剂: ${cleanFormulas.length}\n\n`;

  patients.forEach((p) => {
    md += `## 患者档案：${p.name} (${p.gender}, ${p.age}岁)\n\n`;
    md += `- **电话**: ${p.phone || '无'}\n`;
    md += `- **临床标签**: ${(p.tags || []).join(', ') || '无'}\n`;
    md += `- **过敏史**: ${p.allergies || '无'}\n`;
    md += `- **住址**: ${p.address || '无'}\n`;
    md += `- **建档日期**: ${p.firstVisitDate}\n\n`;
    const pVisits = normalizedVisits.filter((v) => v.patientId === p.id);
    md += `### 诊疗时间轴\n\n`;
    pVisits.forEach((v) => {
      const imgs = getVisitSectionImages(v);
      const examText = getVisitExamSummaryText(v) || '无';
      const rxText = getVisitPrescriptionSummaryText(v) || '无';
      md += `#### 就诊记录：${v.date} [${v.visitType}]\n\n`;
      md += `##### 诊疗记录+图片导入\n\n${examText}\n\n`;
      if (imgs.exam.length > 0) {
        md += `**诊疗图片（舌苔照片/患者面象/病情/医院化验单/检查报告图片，共 ${imgs.exam.length} 张）**:\n\n`;
        imgs.exam.forEach((img) => {
          md += `![诊疗图片](${img})\n\n`;
        });
      }
      md += `##### 处方用药与医嘱文字+图片导入\n\n${rxText}\n\n`;
      if (imgs.prescription.length > 0) {
        md += `**处方图片（手写处方笺/药方拍照图片，共 ${imgs.prescription.length} 张）**:\n\n`;
        imgs.prescription.forEach((img) => {
          md += `![处方图片](${img})\n\n`;
        });
      }
      md += `\n`;
    });
    md += `---\n\n`;
  });

  if (cleanFormulas.length > 0) {
    md += `## 自拟与导入方剂库（共 ${cleanFormulas.length} 首）\n\n`;
    cleanFormulas.forEach((f) => {
      md += `### ${f.name}（${f.category} · ${f.source}）\n\n`;
      if (f.composition.length > 0) md += `- **组成**: ${formatCompositionText(f.composition)}\n`;
      if (f.indication) md += `- **主治**: ${f.indication}\n`;
      if (f.usage) md += `- **用法**: ${f.usage}\n`;
      if (f.contraindication) md += `- **禁忌**: ${f.contraindication}\n`;
      if (f.originalText) md += `- **原文/备注**: ${f.originalText}\n`;
      md += `\n`;
      if (f.images && f.images.length > 0) {
        f.images.forEach((img) => {
          md += `![方剂图片](${img})\n\n`;
        });
      }
    });
    md += `---\n\n`;
  }

  md += `\n<!--MUYUAN_JSON_START\n${JSON.stringify({ patients, visits: cleanVisits, customFormulas: cleanFormulas })}\nMUYUAN_JSON_END-->\n`;

  const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
  return triggerDownload(blob, `${getExportPrefix(filePrefix)}_医案笔记含图_${getDateTimeStamp()}.md`);
};

const collectVisitImages = (v: VisitRecord): string[] => getVisitSectionImages(v).all;

// Build shared HTML body for HTML export (aligned strictly with the 3 sections + customFormulas)
const buildRichHtmlBody = (
  patients: Patient[],
  visits: VisitRecord[],
  isWordDoc: boolean,
  customFormulas: FormulaTemplate[] = []
) => {
  const normalizedVisits = visits.map(normalizeVisitRecord);
  const cleanVisits = normalizedVisits.map(toCleanExportVisit);
  const cleanFormulas = normalizeImportedFormulas(customFormulas);
  let body = '';
  body += `<h1>沐源医话 - 中医电子医案病历档案</h1>`;
  body += `<p class="summary">导出时间：${escapeHtml(new Date().toLocaleString())} ｜ 患者档案数：${patients.length} 位 ｜ 医案总数：${cleanVisits.length} 诊 ｜ 自拟/导入方剂：${cleanFormulas.length} 首</p>`;

  patients.forEach((p) => {
    body += `<h2>患者档案：${escapeHtml(p.name)}（${escapeHtml(p.gender)}，${p.age}岁） ｜ 电话：${escapeHtml(p.phone || '无')} ｜ 过敏史：${escapeHtml(p.allergies || '无')} ｜ 住址：${escapeHtml(p.address || '无')} ｜ 建档：${escapeHtml(p.firstVisitDate)}</h2>`;
    const pVisits = normalizedVisits.filter((v) => v.patientId === p.id);
    if (pVisits.length === 0) {
      body += `<p style="color:#6b7280;font-size:13px;">暂无看诊记录（建档日期：${escapeHtml(p.firstVisitDate)}）</p>`;
    }
    pVisits.forEach((v) => {
      const imgs = getVisitSectionImages(v);
      const examHtml = escapeHtml(getVisitExamSummaryText(v) || '无').replace(/\n/g, '<br/>');
      const rxHtml = escapeHtml(getVisitPrescriptionSummaryText(v) || '无').replace(/\n/g, '<br/>');
      const widthAttr = isWordDoc ? 'width="260"' : '';

      body += `<div class="card">`;
      body += `<div class="meta"><strong>就诊时间：${escapeHtml(v.date)}</strong> ｜ 就诊类型：<strong>${escapeHtml(v.visitType)}</strong></div>`;
      body += `<div style="margin-top:8px;"><strong>诊疗记录：</strong><div style="margin-top:4px;line-height:1.65;">${examHtml}</div></div>`;
      if (imgs.exam.length > 0) {
        body += `<div style="margin-top:10px;"><strong>诊疗图片（舌苔照片/患者面象/病情/医院化验单/检查报告图片，共 ${imgs.exam.length} 张）：</strong><br/>`;
        imgs.exam.forEach((img) => {
          body += `<img ${widthAttr} src="${img}" alt="诊疗图片" style="max-width:280px;max-height:280px;border-radius:8px;border:1px solid #d1d5db;margin:6px 8px 6px 0;object-fit:contain;" />`;
        });
        body += `</div>`;
      }
      body += `<div style="margin-top:12px;padding-top:10px;border-top:1px dashed #cbd5e1;"><strong>处方用药与医嘱：</strong><div style="margin-top:4px;line-height:1.65;">${rxHtml}</div></div>`;
      if (imgs.prescription.length > 0) {
        body += `<div style="margin-top:10px;"><strong>处方图片（手写处方笺/药方拍照图片，共 ${imgs.prescription.length} 张）：</strong><br/>`;
        imgs.prescription.forEach((img) => {
          body += `<img ${widthAttr} src="${img}" alt="处方图片" style="max-width:280px;max-height:280px;border-radius:8px;border:1px solid #d1d5db;margin:6px 8px 6px 0;object-fit:contain;" />`;
        });
        body += `</div>`;
      }
      body += `</div>`;
    });
  });

  if (cleanFormulas.length > 0) {
    const widthAttr = isWordDoc ? 'width="260"' : '';
    body += `<h2>自拟与导入方剂库（共 ${cleanFormulas.length} 首）</h2>`;
    cleanFormulas.forEach((f) => {
      body += `<div class="card">`;
      body += `<div class="meta"><strong>${escapeHtml(f.name)}</strong> ｜ 分类：${escapeHtml(f.category)} ｜ 来源：${escapeHtml(f.source)}</div>`;
      if (f.composition.length > 0) {
        body += `<div style="margin-top:6px;"><strong>组成：</strong>${escapeHtml(formatCompositionText(f.composition))}</div>`;
      }
      if (f.indication) {
        body += `<div style="margin-top:6px;"><strong>主治：</strong>${escapeHtml(f.indication).replace(/\n/g, '<br/>')}</div>`;
      }
      if (f.usage) {
        body += `<div style="margin-top:6px;"><strong>用法：</strong>${escapeHtml(f.usage)}</div>`;
      }
      if (f.contraindication) {
        body += `<div style="margin-top:6px;"><strong>禁忌：</strong>${escapeHtml(f.contraindication)}</div>`;
      }
      if (f.originalText) {
        body += `<div style="margin-top:6px;"><strong>原文/备注：</strong>${escapeHtml(f.originalText).replace(/\n/g, '<br/>')}</div>`;
      }
      if (f.images && f.images.length > 0) {
        body += `<div style="margin-top:10px;"><strong>方剂图片（共 ${f.images.length} 张）：</strong><br/>`;
        f.images.forEach((img) => {
          body += `<img ${widthAttr} src="${img}" alt="方剂图片" style="max-width:280px;max-height:280px;border-radius:8px;border:1px solid #d1d5db;margin:6px 8px 6px 0;object-fit:contain;" />`;
        });
        body += `</div>`;
      }
      body += `</div>`;
    });
  }

  // Embed clean lossless JSON payload inside hidden script so re-importing .html recovers all 3 sections + images + customFormulas
  const safeJson = JSON.stringify({
    patients,
    visits: cleanVisits,
    customFormulas: cleanFormulas,
  }).replace(/</g, '\\u003c');
  body += `<script id="muyuan-ehr-payload" type="application/json">${safeJson}</script>`;
  return body;
};

// 4. HTML Export
export const buildPrintableHtmlPayload = (
  patients: Patient[],
  visits: VisitRecord[],
  filePrefix?: string,
  customFormulas: FormulaTemplate[] = []
): ExportedFilePayload => {
  const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>沐源医话 - 电子医案打印单</title>
  <style>
    @page{size:A4;margin:12mm;}
    body{font-family:"PingFang SC","Microsoft YaHei",sans-serif;padding:20px;color:#1e293b;max-width:960px;margin:auto;background:#f8fafc;}
    .print-bar{display:flex;align-items:center;justify-content:space-between;background:#064e3b;color:#fff;padding:12px 16px;border-radius:12px;margin-bottom:20px;}
    .print-btn{background:#d97706;color:#fff;border:none;padding:8px 16px;border-radius:8px;font-weight:bold;cursor:pointer;font-size:14px;}
    h1{color:#065f46;border-bottom:3px solid #065f46;padding-bottom:10px;font-size:22px;}
    .summary{color:#475569;font-size:13px;margin-bottom:20px;}
    h2{color:#047857;margin-top:24px;font-size:17px;border-left:4px solid #059669;padding-left:10px;}
    .card{background:#ffffff;border:1px solid #cbd5e1;border-radius:12px;padding:16px;margin-bottom:14px;break-inside:avoid;}
    .meta{color:#065f46;font-size:13px;margin-bottom:10px;border-bottom:1px solid #f1f5f9;padding-bottom:6px;}
    .herb{display:inline-block;background:#ecfdf5;color:#065f46;border:1px solid #a7f3d0;padding:3px 8px;border-radius:6px;margin:2px;font-size:13px;}
    @media print{.print-bar{display:none !important;}body{background:#fff;padding:0;}}
  </style>
</head>
<body>
<div class="print-bar">
  <span>沐源医话 · A4 病历打印单</span>
  <button class="print-btn" onclick="window.print()">立即打印 / 存为 PDF</button>
</div>
${buildRichHtmlBody(patients, visits, false, customFormulas)}
</body>
</html>`;

  const filename = `${getExportPrefix(filePrefix)}_病历打印单_${getDateTimeStamp()}.html`;
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  return {
    blob,
    filename,
    mimeType: 'text/html;charset=utf-8',
    sizeLabel: formatByteSize(blob.size),
    isText: true,
  };
};

export const exportToHtml = (
  patients: Patient[],
  visits: VisitRecord[],
  filePrefix?: string,
  customFormulas: FormulaTemplate[] = []
): ExportedFilePayload => {
  const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>沐源医话 - 电子医案病历档案</title>
  <style>
    body{font-family:"PingFang SC","Microsoft YaHei",sans-serif;padding:24px;color:#1e293b;max-width:960px;margin:auto;background:#f8fafc;}
    h1{color:#065f46;border-bottom:3px solid #065f46;padding-bottom:10px;font-size:24px;}
    .summary{color:#475569;font-size:14px;margin-bottom:24px;}
    h2{color:#047857;margin-top:28px;font-size:18px;border-left:4px solid #059669;padding-left:10px;}
    .card{background:#ffffff;border:1px solid #e2e8f0;border-radius:14px;padding:18px;margin-bottom:16px;box-shadow:0 1px 3px rgba(0,0,0,0.05);}
    .meta{color:#065f46;font-size:13px;margin-bottom:10px;border-bottom:1px solid #f1f5f9;padding-bottom:6px;}
    .herb{display:inline-block;background:#ecfdf5;color:#065f46;border:1px solid #a7f3d0;padding:3px 8px;border-radius:6px;margin:2px;font-size:13px;}
  </style>
</head>
<body>
${buildRichHtmlBody(patients, visits, false, customFormulas)}
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  return triggerDownload(blob, `${getExportPrefix(filePrefix)}_网页病历含图_${getDateTimeStamp()}.html`);
};

// Helper: decode Base64 data URI to Uint8Array and normalize format + dimensions for DOC / DOCX
const base64ToUint8Array = (base64: string): Uint8Array => {
  const cleanB64 = base64.replace(/\s+/g, '');
  const binary = atob(cleanB64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
};

const utf8ToBase64 = (text: string): string => {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
};

const base64ToUtf8 = (b64: string): string => {
  const bytes = base64ToUint8Array(b64);
  return new TextDecoder('utf-8').decode(bytes);
};

const HEX_LUT: string[] = Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, '0'));

const uint8ToRtfHex = (bytes: Uint8Array): string => {
  const lines: string[] = [];
  let line = '';
  for (let i = 0; i < bytes.length; i++) {
    line += HEX_LUT[bytes[i]];
    if (line.length >= 128) {
      lines.push(line);
      line = '';
    }
  }
  if (line) lines.push(line);
  return lines.join('\r\n');
};

const detectBinaryImageType = (bytes: Uint8Array): 'jpg' | 'png' | 'gif' | 'bmp' | null => {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'jpg';
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return 'png';
  }
  if (bytes.length >= 4 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) {
    return 'gif';
  }
  if (bytes.length >= 2 && bytes[0] === 0x42 && bytes[1] === 0x4d) {
    return 'bmp';
  }
  return null;
};

const prepareDocxImage = async (
  srcUrl: string,
  requireJpegOrPng = false
): Promise<{ type: 'png' | 'jpg' | 'gif' | 'bmp'; data: Uint8Array; width: number; height: number } | null> => {
  if (!srcUrl || typeof srcUrl !== 'string') return null;

  const dimensions = await new Promise<{ width: number; height: number; img: HTMLImageElement | null }>((resolve) => {
    let settled = false;
    const finish = (res: { width: number; height: number; img: HTMLImageElement | null }) => {
      if (settled) return;
      settled = true;
      resolve(res);
    };
    const timer = window.setTimeout(() => finish({ width: 360, height: 270, img: null }), 3000);
    const img = new Image();
    if (!srcUrl.startsWith('data:') && !srcUrl.startsWith('blob:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => {
      window.clearTimeout(timer);
      const natW = img.naturalWidth || 400;
      const natH = img.naturalHeight || 300;
      const maxW = 440;
      const maxH = 400;
      const ratio = Math.min(maxW / natW, maxH / natH, 1);
      finish({
        width: Math.max(60, Math.round(natW * ratio)),
        height: Math.max(60, Math.round(natH * ratio)),
        img,
      });
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      finish({ width: 360, height: 270, img: null });
    };
    img.src = srcUrl;
  });

  const mimeMatch = srcUrl.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,([\s\S]+)$/);
  if (mimeMatch) {
    const subType = mimeMatch[1].toLowerCase();
    const rawB64 = mimeMatch[2];
    try {
      const bytes = base64ToUint8Array(rawB64);
      const magicType = detectBinaryImageType(bytes);
      const resolvedType =
        magicType ||
        (subType === 'png'
          ? 'png'
          : subType === 'jpeg' || subType === 'jpg'
          ? 'jpg'
          : subType === 'gif'
          ? 'gif'
          : subType === 'bmp'
          ? 'bmp'
          : null);

      if (resolvedType && (!requireJpegOrPng || resolvedType === 'jpg' || resolvedType === 'png')) {
        return {
          type: resolvedType,
          data: bytes,
          width: dimensions.width,
          height: dimensions.height,
        };
      }
    } catch {
      // fall through to canvas re-encode
    }
  }

  // Convert WebP / SVG / GIF / BMP / blob / asset URLs via offscreen canvas to JPEG or PNG for Word & WPS compatibility
  if (dimensions.img) {
    try {
      const canvas = document.createElement('canvas');
      const natW = dimensions.img.naturalWidth || dimensions.width;
      const natH = dimensions.img.naturalHeight || dimensions.height;
      const maxDim = 1200;
      const scale = Math.min(maxDim / natW, maxDim / natH, 1);
      canvas.width = Math.max(1, Math.round(natW * scale));
      canvas.height = Math.max(1, Math.round(natH * scale));
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(dimensions.img, 0, 0, canvas.width, canvas.height);
        const pngDataUrl = canvas.toDataURL('image/jpeg', 0.88);
        const jpgB64 = pngDataUrl.split(',')[1] || '';
        return {
          type: 'jpg',
          data: base64ToUint8Array(jpgB64),
          width: dimensions.width,
          height: dimensions.height,
        };
      }
    } catch {
      return null;
    }
  }

  return null;
};

const encodeRtfText = (str: string): string => {
  const input = String(str || '');
  let out = '';
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    if (code === 92) {
      out += '\\\\';
    } else if (code === 123) {
      out += '\\{';
    } else if (code === 125) {
      out += '\\}';
    } else if (code === 13) {
      if (input.charCodeAt(i + 1) === 10) i++;
      out += '\\line ';
    } else if (code === 10) {
      out += '\\line ';
    } else if (code === 9) {
      out += '\\tab ';
    } else if (code >= 32 && code <= 126) {
      out += input[i];
    } else {
      const signed = code > 32767 ? code - 65536 : code;
      out += `\\u${signed}?`;
    }
  }
  return out;
};

// 5. DOC Export (Word / WPS / LibreOffice compatible RTF .doc aligned with the 3 sections + customFormulas + embedded images)
export const exportToDoc = async (
  patients: Patient[],
  visits: VisitRecord[],
  filePrefix?: string,
  customFormulas: FormulaTemplate[] = []
): Promise<ExportedFilePayload> => {
  const normalizedVisits = visits.map(normalizeVisitRecord);
  const cleanFormulas = normalizeImportedFormulas(customFormulas);
  const totalImages =
    normalizedVisits.reduce((sum, v) => sum + collectVisitImages(v).length, 0) +
    countFormulaImages(cleanFormulas);
  const parts: string[] = [];

  parts.push(
    '{\\rtf1\\ansi\\ansicpg936\\uc1\\deff0' +
      '{\\fonttbl{\\f0\\fnil\\fcharset134 Microsoft YaHei;}{\\f1\\fnil\\fcharset134 SimSun;}}' +
      '{\\colortbl;\\red6\\green95\\blue70;\\red4\\green120\\blue87;\\red30\\green41\\blue59;\\red71\\green85\\blue105;\\red236\\green253\\blue245;\\red203\\green213\\blue225;}' +
      '\\paperw11906\\paperh16838\\margl1440\\margr1440\\margt1440\\margb1440\\f0\\fs21\\cf3 '
  );

  parts.push(
    `{\\pard\\sa140\\brdrb\\brdrs\\brdrw15\\brdrcf1\\b\\fs34\\cf1 ${encodeRtfText('沐源医话 - 中医电子医案病历档案')}\\par}\r\n`
  );
  parts.push(
    `{\\pard\\sa200\\fs19\\cf4 ${encodeRtfText(
      `导出时间：${new Date().toLocaleString()} ｜ 患者档案数：${patients.length} 位 ｜ 医案总数：${normalizedVisits.length} 诊 ｜ 自拟/导入方剂：${cleanFormulas.length} 首 ｜ 随附图片：${totalImages} 张`
    )}\\par}\r\n`
  );

  const pushLabeled = (label: string, val: string) => {
    parts.push(
      `{\\pard\\sa70\\sl280\\slmult1{\\b\\cf3 ${encodeRtfText(label + '：')}}{\\cf3 ${encodeRtfText(val || '无')}}\\par}\r\n`
    );
  };

  for (const p of patients) {
    parts.push(
      `{\\pard\\sb220\\sa120\\cbpat5\\box\\brdrs\\brdrw10\\brdrcf6\\b\\fs23\\cf2 ${encodeRtfText(
        `患者档案：${p.name}（${p.gender}，${p.age}岁） ｜ 电话：${p.phone || '无'} ｜ 过敏史：${p.allergies || '无'} ｜ 建档日期：${p.firstVisitDate}`
      )}\\par}\r\n`
    );

    const pVisits = normalizedVisits.filter((v) => v.patientId === p.id);
    if (pVisits.length === 0) {
      parts.push(
        `{\\pard\\sa120\\i\\fs20\\cf4 ${encodeRtfText(`暂无看诊记录（建档日期：${p.firstVisitDate}）`)}\\par}\r\n`
      );
      continue;
    }

    for (const v of pVisits) {
      const imgs = getVisitSectionImages(v);
      parts.push(
        `{\\pard\\sb140\\sa90\\brdrb\\brdrs\\brdrw6\\brdrcf6\\b\\fs22\\cf1 ${encodeRtfText(
          `就诊时间：${v.date} [${v.visitType}]`
        )}\\par}\r\n`
      );

      pushLabeled('诊疗记录', getVisitExamSummaryText(v) || '无');

      if (imgs.exam.length > 0) {
        parts.push(
          `{\\pard\\sb60\\sa60\\b\\fs21\\cf2 ${encodeRtfText(
            `诊疗图片（舌苔照片/患者面象/病情/医院化验单/检查报告图片，共 ${imgs.exam.length} 张）：`
          )}\\par}\r\n`
        );
        for (let idx = 0; idx < imgs.exam.length; idx++) {
          const prepared = await prepareDocxImage(imgs.exam[idx], true);
          if (prepared && (prepared.type === 'jpg' || prepared.type === 'png')) {
            const blipTag = prepared.type === 'png' ? '\\pngblip' : '\\jpegblip';
            const picW = Math.round(prepared.width * 26.4583);
            const picH = Math.round(prepared.height * 26.4583);
            const goalW = Math.min(prepared.width * 15, 7200);
            const goalH = Math.max(300, Math.round((prepared.height / Math.max(1, prepared.width)) * goalW));
            const hexBody = uint8ToRtfHex(prepared.data);
            parts.push(
              `{\\pard\\sa100{\\pict${blipTag}\\picw${picW}\\pich${picH}\\picwgoal${goalW}\\pichgoal${goalH}\r\n${hexBody}\r\n}\\par}\r\n`
            );
          }
        }
      }

      pushLabeled('处方用药与医嘱', getVisitPrescriptionSummaryText(v) || '无');

      if (imgs.prescription.length > 0) {
        parts.push(
          `{\\pard\\sb60\\sa60\\b\\fs21\\cf2 ${encodeRtfText(
            `处方图片（手写处方笺/药方拍照图片，共 ${imgs.prescription.length} 张）：`
          )}\\par}\r\n`
        );
        for (let idx = 0; idx < imgs.prescription.length; idx++) {
          const prepared = await prepareDocxImage(imgs.prescription[idx], true);
          if (prepared && (prepared.type === 'jpg' || prepared.type === 'png')) {
            const blipTag = prepared.type === 'png' ? '\\pngblip' : '\\jpegblip';
            const picW = Math.round(prepared.width * 26.4583);
            const picH = Math.round(prepared.height * 26.4583);
            const goalW = Math.min(prepared.width * 15, 7200);
            const goalH = Math.max(300, Math.round((prepared.height / Math.max(1, prepared.width)) * goalW));
            const hexBody = uint8ToRtfHex(prepared.data);
            parts.push(
              `{\\pard\\sa100{\\pict${blipTag}\\picw${picW}\\pich${picH}\\picwgoal${goalW}\\pichgoal${goalH}\r\n${hexBody}\r\n}\\par}\r\n`
            );
          }
        }
      }
    }
  }

  if (cleanFormulas.length > 0) {
    parts.push(
      `{\\pard\\sb240\\sa120\\cbpat5\\box\\brdrs\\brdrw10\\brdrcf6\\b\\fs24\\cf1 ${encodeRtfText(
        `自拟与导入方剂库（共 ${cleanFormulas.length} 首）`
      )}\\par}\r\n`
    );
    for (const f of cleanFormulas) {
      parts.push(
        `{\\pard\\sb120\\sa80\\brdrb\\brdrs\\brdrw6\\brdrcf6\\b\\fs22\\cf2 ${encodeRtfText(
          `[自拟方剂] 方名：${f.name} ｜ 分类：${f.category} ｜ 来源：${f.source}`
        )}\\par}\r\n`
      );
      if (f.composition.length > 0) pushLabeled('组成', formatCompositionText(f.composition));
      if (f.indication) pushLabeled('主治', f.indication);
      if (f.usage) pushLabeled('用法', f.usage);
      if (f.contraindication) pushLabeled('禁忌', f.contraindication);
      if (f.originalText) pushLabeled('原文', f.originalText);
      if (f.images && f.images.length > 0) {
        parts.push(
          `{\\pard\\sb60\\sa60\\b\\fs21\\cf2 ${encodeRtfText(
            `方剂图片（共 ${f.images.length} 张）：`
          )}\\par}\r\n`
        );
        for (const img of f.images) {
          const prepared = await prepareDocxImage(img, true);
          if (prepared && (prepared.type === 'jpg' || prepared.type === 'png')) {
            const blipTag = prepared.type === 'png' ? '\\pngblip' : '\\jpegblip';
            const picW = Math.round(prepared.width * 26.4583);
            const picH = Math.round(prepared.height * 26.4583);
            const goalW = Math.min(prepared.width * 15, 7200);
            const goalH = Math.max(300, Math.round((prepared.height / Math.max(1, prepared.width)) * goalW));
            parts.push(
              `{\\pard\\sa100{\\pict${blipTag}\\picw${picW}\\pich${picH}\\picwgoal${goalW}\\pichgoal${goalH}\r\n${uint8ToRtfHex(prepared.data)}\r\n}\\par}\r\n`
            );
          }
        }
      }
    }
  }

  // Embed clean 3-div base64 JSON in an RTF ignorable destination so Word/WPS hides it while re-import recovers 100% data + sectionImages + customFormulas
  const cleanVisits = normalizedVisits.map(toCleanExportVisit);
  const payloadB64 = utf8ToBase64(
    JSON.stringify({ patients, visits: cleanVisits, customFormulas: cleanFormulas })
  );
  parts.push(`{\\*\\muyuanjson MUYUAN_RTF_JSON_B64:${payloadB64}}`);
  parts.push('}');

  const rtfContent = parts.join('');
  const blob = new Blob([rtfContent], { type: 'application/msword;charset=utf-8' });
  return triggerDownload(blob, `${getExportPrefix(filePrefix)}_Word医案文档含图_${getDateTimeStamp()}.doc`);
};

// 5b. Native DOCX Export (.docx OOXML aligned with the 3 sections + customFormulas + embedded binary images per section)
export const exportToDocx = async (
  patients: Patient[],
  visits: VisitRecord[],
  filePrefix?: string,
  customFormulas: FormulaTemplate[] = []
): Promise<ExportedFilePayload> => {
  const normalizedVisits = visits.map(normalizeVisitRecord);
  const cleanFormulas = normalizeImportedFormulas(customFormulas);
  const children: Paragraph[] = [];
  const totalImages =
    normalizedVisits.reduce((sum, v) => sum + collectVisitImages(v).length, 0) +
    countFormulaImages(cleanFormulas);

  children.push(
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      spacing: { after: 140 },
      border: {
        bottom: { color: '065F46', space: 4, style: BorderStyle.SINGLE, size: 12 },
      },
      children: [
        new TextRun({
          text: '沐源医话 - 中医电子医案病历档案',
          bold: true,
          size: 34,
          color: '065F46',
        }),
      ],
    })
  );

  children.push(
    new Paragraph({
      spacing: { after: 220 },
      children: [
        new TextRun({
          text: `导出时间：${new Date().toLocaleString()} ｜ 患者档案数：${patients.length} 位 ｜ 医案总数：${normalizedVisits.length} 诊 ｜ 自拟/导入方剂：${cleanFormulas.length} 首 ｜ 随附图片：${totalImages} 张`,
          size: 20,
          color: '475569',
        }),
      ],
    })
  );

  const addMultilineSection = (label: string, value: string) => {
    const lines = (value || '无').split('\n');
    children.push(
      new Paragraph({
        spacing: { before: 60, after: 40 },
        children: [
          new TextRun({ text: `${label}：`, bold: true, size: 22, color: '065F46' }),
        ],
      })
    );
    lines.forEach((line) => {
      children.push(
        new Paragraph({
          spacing: { after: 50 },
          children: [new TextRun({ text: line || ' ', size: 21, color: '334155' })],
        })
      );
    });
  };

  for (const p of patients) {
    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 240, after: 100 },
        shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'ECFDF5' },
        children: [
          new TextRun({
            text: `患者档案：${p.name}｜性别：${p.gender}｜年龄：${p.age}｜电话：${p.phone || '无'}｜过敏史：${p.allergies || '无'}｜标签：${(p.tags || []).join(',') || '无'}｜建档日期：${p.firstVisitDate}｜住址：${p.address || '无'}｜患者ID：${p.id}`,
            bold: true,
            size: 23,
            color: '047857',
          }),
        ],
      })
    );

    const pVisits = normalizedVisits.filter((v) => v.patientId === p.id);
    if (pVisits.length === 0) {
      children.push(
        new Paragraph({
          spacing: { after: 120 },
          children: [new TextRun({ text: '暂无看诊记录', italics: true, size: 20, color: '64748B' })],
        })
      );
      continue;
    }

    for (const v of pVisits) {
      const imgs = getVisitSectionImages(v);
      children.push(
        new Paragraph({
          spacing: { before: 160, after: 100 },
          border: {
            bottom: { color: 'CBD5E1', space: 3, style: BorderStyle.SINGLE, size: 6 },
          },
          children: [
            new TextRun({
              text: `[就诊记录] 日期：${v.date}｜类型：${v.visitType}｜医案ID：${v.id}`,
              bold: true,
              size: 22,
              color: '065F46',
            }),
          ],
        })
      );

      addMultilineSection('诊疗记录', getVisitExamSummaryText(v));

      if (imgs.exam.length > 0) {
        children.push(
          new Paragraph({
            spacing: { before: 80, after: 60 },
            children: [
              new TextRun({
                text: `诊疗图片（舌苔照片/患者面象/病情/医院化验单/检查报告图片，共 ${imgs.exam.length} 张）：`,
                bold: true,
                size: 21,
                color: '047857',
              }),
            ],
          })
        );
        for (let idx = 0; idx < imgs.exam.length; idx++) {
          const prepared = await prepareDocxImage(imgs.exam[idx]);
          if (prepared) {
            children.push(
              new Paragraph({
                spacing: { after: 100 },
                children: [
                  new ImageRun({
                    type: prepared.type,
                    data: prepared.data,
                    transformation: {
                      width: prepared.width,
                      height: prepared.height,
                    },
                  }),
                ],
              })
            );
          }
        }
      }

      addMultilineSection('处方用药与医嘱', getVisitPrescriptionSummaryText(v));

      if (imgs.prescription.length > 0) {
        children.push(
          new Paragraph({
            spacing: { before: 80, after: 60 },
            children: [
              new TextRun({
                text: `处方图片（手写处方笺/药方拍照图片，共 ${imgs.prescription.length} 张）：`,
                bold: true,
                size: 21,
                color: '047857',
              }),
            ],
          })
        );
        for (let idx = 0; idx < imgs.prescription.length; idx++) {
          const prepared = await prepareDocxImage(imgs.prescription[idx]);
          if (prepared) {
            children.push(
              new Paragraph({
                spacing: { after: 100 },
                children: [
                  new ImageRun({
                    type: prepared.type,
                    data: prepared.data,
                    transformation: {
                      width: prepared.width,
                      height: prepared.height,
                    },
                  }),
                ],
              })
            );
          }
        }
      }
    }
  }

  if (cleanFormulas.length > 0) {
    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 280, after: 120 },
        shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'ECFDF5' },
        children: [
          new TextRun({
            text: `自拟与导入方剂库（共 ${cleanFormulas.length} 首）`,
            bold: true,
            size: 26,
            color: '065F46',
          }),
        ],
      })
    );

    for (const f of cleanFormulas) {
      children.push(
        new Paragraph({
          spacing: { before: 140, after: 80 },
          border: {
            bottom: { color: 'CBD5E1', space: 3, style: BorderStyle.SINGLE, size: 6 },
          },
          children: [
            new TextRun({
              text: `[自拟方剂] 方名：${f.name}｜分类：${f.category}｜来源：${f.source}｜方剂ID：${f.id}`,
              bold: true,
              size: 22,
              color: '047857',
            }),
          ],
        })
      );

      if (f.composition.length > 0) addMultilineSection('组成', formatCompositionText(f.composition));
      if (f.indication) addMultilineSection('主治', f.indication);
      if (f.usage) addMultilineSection('用法', f.usage);
      if (f.contraindication) addMultilineSection('禁忌', f.contraindication);
      if (f.originalText) addMultilineSection('原文', f.originalText);

      if (f.images && f.images.length > 0) {
        children.push(
          new Paragraph({
            spacing: { before: 80, after: 60 },
            children: [
              new TextRun({
                text: `方剂图片（共 ${f.images.length} 张）：`,
                bold: true,
                size: 21,
                color: '047857',
              }),
            ],
          })
        );
        for (const img of f.images) {
          const prepared = await prepareDocxImage(img);
          if (prepared) {
            children.push(
              new Paragraph({
                spacing: { after: 100 },
                children: [
                  new ImageRun({
                    type: prepared.type,
                    data: prepared.data,
                    transformation: {
                      width: prepared.width,
                      height: prepared.height,
                    },
                  }),
                ],
              })
            );
          }
        }
      }
    }
  }

  const doc = new Document({
    creator: '沐源医话',
    title: '沐源医话 - 中医电子医案病历档案',
    description: '由沐源医话中医电子医案系统导出（含3大看诊板块文字记录、分区诊疗图片与自拟/导入方剂）',
    sections: [{ children }],
  });

  const blob = await Packer.toBlob(doc);
  return triggerDownload(blob, `${getExportPrefix(filePrefix)}_Word医案文档含图_${getDateTimeStamp()}.docx`);
};

// 6. CSV Export (aligned with the 3 sections + partitioned image columns + lossless custom formulas section)
const escapeCsvCell = (val: string | number | undefined) => {
  const str = String(val ?? '');
  return `"${str.replace(/"/g, '""')}"`;
};

const CSV_FORMULAS_MARKER = '###MUYUAN_CUSTOM_FORMULAS###';

export const exportToCsv = (
  patients: Patient[],
  visits: VisitRecord[],
  filePrefix?: string,
  customFormulas: FormulaTemplate[] = []
): ExportedFilePayload => {
  const normalizedVisits = visits.map(normalizeVisitRecord);
  const cleanFormulas = normalizeImportedFormulas(customFormulas);
  const headers = [
    '患者ID', '患者姓名', '性别', '年龄', '电话', '拼音', '标签', '过敏史', '住址', '建档日期',
    '医案ID', '就诊日期', '就诊类型',
    '诊疗记录', '处方用药与医嘱', '患者备注',
    '诊疗图片数量', '诊疗图片Base64(|||分隔)',
    '处方图片数量', '处方图片Base64(|||分隔)'
  ];
  let csv = '\uFEFF' + headers.map(escapeCsvCell).join(',') + '\n';
  const exportedPatientIds = new Set<string>();

  normalizedVisits.forEach((v) => {
    const p = patients.find((pt) => pt.id === v.patientId);
    if (p) exportedPatientIds.add(p.id);
    const imgs = getVisitSectionImages(v);
    const row = [
      p?.id || v.patientId,
      p?.name || v.patientName,
      p?.gender || '男',
      p?.age ?? 40,
      p?.phone || '',
      p?.pinyin || '',
      (p?.tags || []).join('|'),
      p?.allergies || '',
      p?.address || '',
      p?.firstVisitDate || '',
      v.id,
      v.date,
      v.visitType,
      getVisitExamSummaryText(v),
      getVisitPrescriptionSummaryText(v, false),
      cleanDummyValue(v.advice, ['无']),
      imgs.exam.length,
      imgs.exam.join('|||'),
      imgs.prescription.length,
      imgs.prescription.join('|||'),
    ];
    csv += row.map(escapeCsvCell).join(',') + '\n';
  });

  // Also include patients with 0 visits so CSV backup never drops archived patients
  patients.forEach((p) => {
    if (exportedPatientIds.has(p.id)) return;
    const row = [
      p.id,
      p.name,
      p.gender,
      p.age,
      p.phone || '',
      p.pinyin || '',
      (p.tags || []).join('|'),
      p.allergies || '',
      p.address || '',
      p.firstVisitDate || '',
      '',
      '',
      '',
      '',
      '',
      '',
      0,
      '',
      0,
      '',
    ];
    csv += row.map(escapeCsvCell).join(',') + '\n';
  });

  if (cleanFormulas.length > 0) {
    csv += `\n${CSV_FORMULAS_MARKER}\n`;
    const fHeaders = [
      '方剂ID', '方名', '分类', '来源', '组成', '主治', '用法', '禁忌', '原文',
      '图片数量', '方剂图片Base64(|||分隔)', '创建时间', '更新时间',
    ];
    csv += fHeaders.map(escapeCsvCell).join(',') + '\n';
    cleanFormulas.forEach((f) => {
      const fRow = [
        f.id,
        f.name,
        f.category,
        f.source,
        formatCompositionText(f.composition),
        f.indication || '',
        f.usage || '',
        f.contraindication || '',
        f.originalText || '',
        f.images?.length || 0,
        (f.images || []).join('|||'),
        f.createdAt || '',
        f.updatedAt || '',
      ];
      csv += fRow.map(escapeCsvCell).join(',') + '\n';
    });
  }

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  return triggerDownload(blob, `${getExportPrefix(filePrefix)}_医案表格含图_${getDateTimeStamp()}.csv`);
};

// 7. XLSX Export (Multi-sheet Excel workbook aligned with 3 sections + chunked Base64 images + custom formulas sheets)
export const exportToXlsx = (
  patients: Patient[],
  visits: VisitRecord[],
  filePrefix?: string,
  customFormulas: FormulaTemplate[] = []
): ExportedFilePayload => {
  const normalizedVisits = visits.map(normalizeVisitRecord);
  const cleanFormulas = normalizeImportedFormulas(customFormulas);
  const wb = XLSX.utils.book_new();

  // Sheet 1: 医案明细
  const visitRows = normalizedVisits.map((v) => {
    const p = patients.find((pt) => pt.id === v.patientId);
    const imgs = getVisitSectionImages(v);
    return {
      '医案ID': v.id,
      '患者ID': v.patientId,
      '患者姓名': p?.name || v.patientName,
      '性别': p?.gender || '',
      '年龄': p?.age ?? '',
      '电话': p?.phone || '',
      '就诊日期': v.date,
      '就诊类型': v.visitType,
      '诊疗记录': getVisitExamSummaryText(v),
      '处方用药与医嘱': getVisitPrescriptionSummaryText(v, false),
      '患者备注': v.advice || '',
      '诊疗记录图片数量': imgs.exam.length,
      '处方图片数量': imgs.prescription.length,
      '附带图片总数': imgs.all.length,
    };
  });
  const wsVisits = XLSX.utils.json_to_sheet(
    visitRows.length > 0
      ? visitRows
      : [{ '患者姓名': patients[0]?.name || '', '提示': '暂无看诊记录（可先查看“患者档案”工作表）' }]
  );
  XLSX.utils.book_append_sheet(wb, wsVisits, '医案明细');

  // Sheet 2: 患者档案
  const patientRows = patients.map((p) => ({
    '患者ID': p.id,
    '姓名': p.name,
    '性别': p.gender,
    '年龄': p.age,
    '电话': p.phone,
    '拼音': p.pinyin,
    '建档日期': p.firstVisitDate,
    '临床标签': (p.tags || []).join(','),
    '过敏史': p.allergies || '',
    '家庭住址': p.address || '',
  }));
  const wsPatients = XLSX.utils.json_to_sheet(patientRows);
  XLSX.utils.book_append_sheet(wb, wsPatients, '患者档案');

  // Sheet 3: 诊疗图片数据 (Chunk Base64 into 30,000 char segments + preserve 所属板块!)
  const imageRows: Record<string, string | number>[] = [];
  const CHUNK_SIZE = 30000;
  normalizedVisits.forEach((v) => {
    const imgs = getVisitSectionImages(v);
    const taggedList: { section: '诊疗记录' | '处方用药'; data: string }[] = [
      ...imgs.exam.map((data) => ({ section: '诊疗记录' as const, data })),
      ...imgs.prescription.map((data) => ({ section: '处方用药' as const, data })),
    ];
    taggedList.forEach((item, idx) => {
      const row: Record<string, string | number> = {
        '医案ID': v.id,
        '患者姓名': v.patientName,
        '就诊日期': v.date,
        '所属板块': item.section,
        '图片序号': idx + 1,
      };
      const totalChunks = Math.ceil(item.data.length / CHUNK_SIZE);
      row['分片总数'] = totalChunks;
      for (let c = 0; c < totalChunks; c++) {
        row[`数据分片_${c + 1}`] = item.data.slice(c * CHUNK_SIZE, (c + 1) * CHUNK_SIZE);
      }
      imageRows.push(row);
    });
  });
  if (imageRows.length === 0) {
    imageRows.push({ '医案ID': '', '患者姓名': '', '就诊日期': '', '所属板块': '', '图片序号': 0, '分片总数': 0, '数据分片_1': '' });
  }
  const wsImages = XLSX.utils.json_to_sheet(imageRows);
  XLSX.utils.book_append_sheet(wb, wsImages, '诊疗图片数据');

  // Sheet 4: 自拟与导入方剂
  const formulaRows = cleanFormulas.map((f) => ({
    '方剂ID': f.id,
    '方名': f.name,
    '分类': f.category,
    '来源': f.source,
    '组成': formatCompositionText(f.composition),
    '主治': f.indication || '',
    '用法': f.usage || '',
    '禁忌': f.contraindication || '',
    '原文': f.originalText || '',
    '图片数量': f.images?.length || 0,
    '创建时间': f.createdAt || '',
    '更新时间': f.updatedAt || '',
  }));
  const wsFormulas = XLSX.utils.json_to_sheet(
    formulaRows.length > 0
      ? formulaRows
      : [{ '方剂ID': '', '方名': '', '分类': '', '来源': '', '组成': '', '主治': '', '用法': '', '禁忌': '', '原文': '', '图片数量': 0 }]
  );
  XLSX.utils.book_append_sheet(wb, wsFormulas, '自拟与导入方剂');

  // Sheet 5: 方剂图片数据 (Chunk Base64 into 30,000 char segments keyed by 方剂ID)
  const formulaImageRows: Record<string, string | number>[] = [];
  cleanFormulas.forEach((f) => {
    (f.images || []).forEach((imgData, idx) => {
      const row: Record<string, string | number> = {
        '方剂ID': f.id,
        '方名': f.name,
        '图片序号': idx + 1,
      };
      const totalChunks = Math.ceil(imgData.length / CHUNK_SIZE);
      row['分片总数'] = totalChunks;
      for (let c = 0; c < totalChunks; c++) {
        row[`数据分片_${c + 1}`] = imgData.slice(c * CHUNK_SIZE, (c + 1) * CHUNK_SIZE);
      }
      formulaImageRows.push(row);
    });
  });
  if (formulaImageRows.length === 0) {
    formulaImageRows.push({ '方剂ID': '', '方名': '', '图片序号': 0, '分片总数': 0, '数据分片_1': '' });
  }
  const wsFormulaImages = XLSX.utils.json_to_sheet(formulaImageRows);
  XLSX.utils.book_append_sheet(wb, wsFormulaImages, '方剂图片数据');

  const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([wbout], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  return triggerDownload(blob, `${getExportPrefix(filePrefix)}_Excel医案含图_${getDateTimeStamp()}.xlsx`);
};

// ======================== IMPORT PARSERS ========================

// Extract any base64 data:image/... strings from text
const extractBase64Images = (text: string): { cleanText: string; images: string[] } => {
  const regex = /data:image\/[a-zA-Z0-9+.-]+;base64,[A-Za-z0-9+/=]+/g;
  const matches = text.match(regex) || [];
  const uniqueImages = Array.from(new Set(matches));
  // Remove raw base64 strings from display text so notes remain readable
  let cleanText = text
    .replace(/!\[[^\]]*\]\(data:image\/[^)]+\)/g, '[已导入附图]')
    .replace(regex, '[已导入附图]')
    .replace(/<!--MUYUAN_JSON_START[\s\S]*?MUYUAN_JSON_END-->/g, '')
    .trim();
  return { cleanText, images: uniqueImages };
};

// Extract Base64 images from a CSV cell (handles |||-separated images and line-wrapped Base64)
const extractCsvImages = (cell: string): string[] => {
  if (!cell || !cell.includes('data:image/')) return [];
  const parts = cell
    .split(/\|\|\||(?:\r?\n)+(?=\s*data:image\/)/)
    .map((p) => p.trim())
    .filter(Boolean);
  const results: string[] = [];
  for (const part of parts) {
    if (part.includes('data:image/')) {
      const compact = part.replace(/\s+/g, '');
      const matches = compact.match(/data:image\/[a-zA-Z0-9+.-]+;base64,[A-Za-z0-9+/=]+/g) || [];
      results.push(...matches);
    }
  }
  if (results.length === 0) {
    const compactAll = cell.replace(/\s+/g, '');
    return Array.from(new Set(compactAll.match(/data:image\/[a-zA-Z0-9+.-]+;base64,[A-Za-z0-9+/=]+/g) || []));
  }
  return Array.from(new Set(results));
};

// Detect dominant CSV delimiter (comma, tab, or semicolon) across the first logical records outside quotes
const detectCsvDelimiter = (text: string): ',' | '\t' | ';' => {
  const clean = text.replace(/^\uFEFF/, '');
  let inQuotes = false;
  let logicalRows = 0;
  let curComma = 0;
  let curTab = 0;
  let curSemi = 0;
  let bestScore = 0;
  let bestDelim: ',' | '\t' | ';' = ',';

  const commitRow = () => {
    const maxCount = Math.max(curComma, curTab, curSemi);
    if (maxCount > bestScore) {
      bestScore = maxCount;
      if (curTab > curComma && curTab >= curSemi) bestDelim = '\t';
      else if (curSemi > curComma && curSemi > curTab) bestDelim = ';';
      else bestDelim = ',';
    }
    curComma = 0;
    curTab = 0;
    curSemi = 0;
    logicalRows++;
  };

  for (let i = 0; i < clean.length && logicalRows < 10; i++) {
    const ch = clean[i];
    const next = clean[i + 1];
    if (ch === '"') {
      if (inQuotes && next === '"') {
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (!inQuotes) {
      if (ch === ',') curComma++;
      else if (ch === '\t') curTab++;
      else if (ch === ';') curSemi++;
      else if (ch === '\r' && next === '\n') {
        commitRow();
        i++;
      } else if (ch === '\n' || ch === '\r') {
        commitRow();
      }
    }
  }
  commitRow();
  return bestDelim;
};

// Parse CSV/TSV/semicolon-CSV text supporting quoted fields & newlines
const parseCsvRows = (csvText: string): string[][] => {
  const text = csvText.replace(/^\uFEFF/, '');
  const delimiter = detectCsvDelimiter(text);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === delimiter) {
        row.push(cell);
        cell = '';
      } else if (ch === '\r' && next === '\n') {
        row.push(cell);
        rows.push(row);
        row = [];
        cell = '';
        i++;
      } else if (ch === '\n' || ch === '\r') {
        row.push(cell);
        rows.push(row);
        row = [];
        cell = '';
      } else {
        cell += ch;
      }
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
};

const countImages = (visits: VisitRecord[], customFormulas?: FormulaTemplate[]) =>
  visits.reduce((acc, v) => acc + getVisitSectionImages(v).all.length, 0) +
  countFormulaImages(customFormulas);

// Build a single imported patient + visit when importing free-form external text/doc/html/md
const buildSingleNoteResult = (
  titleHint: string,
  content: string,
  images: string[],
  sourceFormat: string
): ParsedImportResult => {
  const today = getDateStamp();
  const pid = 'p-' + Date.now();
  const patientName = titleHint || `导入患者_${new Date().toLocaleTimeString().slice(0, 5)}`;

  const patient: Patient = {
    id: pid,
    name: patientName,
    gender: '男',
    age: 45,
    phone: '',
    pinyin: 'daoru',
    firstVisitDate: today,
    tags: ['外部导入', sourceFormat],
    allergies: '无',
  };

  const visit: VisitRecord = normalizeVisitRecord({
    id: 'v-' + Date.now(),
    patientId: pid,
    patientName: patient.name,
    date: `${today} ${new Date().toTimeString().slice(0, 5)}`,
    visitType: '初诊',
    wangZhen: { complexion: '', spirit: '', tongueBody: '', tongueCoat: '' },
    wenZhen: { voice: '', breath: '' },
    wenZhenInquiry: {
      chiefComplaint: '',
      presentIllness: content,
      coldHeat: '',
      sweat: '',
      headBody: '',
      dietDigest: '',
      sleep: '',
      stoolsUrine: '',
    },
    qieZhen: { pulse: '' },
    diagnosis: '',
    syndrome: '',
    pathogenesis: '',
    formulaName: '',
    herbs: [],
    dosesCount: 0,
    usage: '',
    advice: '',
    images,
    sectionImages: {
      exam: images,
      prescription: [],
    },
    customContent: '',
  });

  return {
    mode: 'single_note',
    patients: [patient],
    visits: [visit],
    imageCount: images.length,
    sourceFormat,
  };
};

// Parse text-based content (JSON / TXT / MD / CSV / HTML / HTML-DOC)
export const parseTextImport = (rawText: string, fileName = ''): ParsedImportResult => {
  const ext = fileName.split('.').pop()?.toLowerCase() || '';
  const text = rawText.replace(/^\uFEFF/, '').trim();

  // 1. Check JSON directly
  if (text.startsWith('{') || text.startsWith('[')) {
    try {
      const parsed = JSON.parse(text);
      if (Array.isArray(parsed.patients) && Array.isArray(parsed.visits)) {
        const normalizedVisits = (parsed.visits as VisitRecord[]).map(normalizeVisitRecord);
        const importedFormulas = normalizeImportedFormulas(parsed.customFormulas);
        return {
          mode: 'structured',
          patients: parsed.patients,
          visits: normalizedVisits,
          customFormulas: importedFormulas,
          imageCount: countImages(normalizedVisits, importedFormulas),
          sourceFormat: 'JSON',
        };
      }
      // Also support importing standalone custom formula JSON directly
      const standaloneFormulas = parseFormulaFileContent(text, fileName);
      if (standaloneFormulas.length > 0) {
        return {
          mode: 'structured',
          patients: [],
          visits: [],
          customFormulas: standaloneFormulas,
          imageCount: countFormulaImages(standaloneFormulas),
          sourceFormat: 'JSON方剂',
        };
      }
    } catch {
      // fall through
    }
  }

  // 2. Check embedded lossless payload in RTF DOC / TXT / MD / HTML / DOC
  const rtfPayloadMatch = text.match(/\{\\\*\\muyuanjson\s+MUYUAN_RTF_JSON_B64:([A-Za-z0-9+/=]+)\}/);
  if (rtfPayloadMatch?.[1]) {
    try {
      const decodedJson = base64ToUtf8(rtfPayloadMatch[1]);
      const parsed = JSON.parse(decodedJson);
      if (Array.isArray(parsed.patients) && Array.isArray(parsed.visits)) {
        const normalizedVisits = (parsed.visits as VisitRecord[]).map(normalizeVisitRecord);
        const importedFormulas = normalizeImportedFormulas(parsed.customFormulas);
        return {
          mode: 'structured',
          patients: parsed.patients,
          visits: normalizedVisits,
          customFormulas: importedFormulas,
          imageCount: countImages(normalizedVisits, importedFormulas),
          sourceFormat: 'DOC',
        };
      }
    } catch {
      // fall through
    }
  }

  // 2b. Check external RTF .doc files with embedded hex pict images
  if (text.startsWith('{\\rtf')) {
    const rtfImages: string[] = [];
    const pictRegex = /\{\\pict\\(pngblip|jpegblip)[^}]*\r?\n([0-9a-fA-F\r\n\s]+)\}/g;
    let m: RegExpExecArray | null;
    while ((m = pictRegex.exec(text)) !== null) {
      const mime = m[1] === 'pngblip' ? 'image/png' : 'image/jpeg';
      const hex = m[2].replace(/\s+/g, '');
      if (hex.length >= 4) {
        const bytes = new Uint8Array(Math.floor(hex.length / 2));
        for (let i = 0; i < bytes.length; i++) {
          bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16) || 0;
        }
        let binary = '';
        const chunk = 0x8000;
        for (let i = 0; i < bytes.length; i += chunk) {
          binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
        }
        rtfImages.push(`data:${mime};base64,${btoa(binary)}`);
      }
    }
    const strippedRtf = text
      .replace(/\{\\\*\\[^{}]*\}/g, ' ')
      .replace(/\{\\pict[\s\S]*?\}/g, ' ')
      .replace(/\{\\fonttbl[\s\S]*?\}\}/g, ' ')
      .replace(/\{\\colortbl[\s\S]*?\}/g, ' ')
      .replace(/\\u(-?\d+)\??/g, (_, n) => {
        const num = parseInt(n, 10);
        return String.fromCharCode(num < 0 ? num + 65536 : num);
      })
      .replace(/\\line\s?/g, '\n')
      .replace(/\\par\b\s?/g, '\n')
      .replace(/\\[a-zA-Z]+-?\d*\s?/g, '')
      .replace(/[{}]/g, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim();

    return buildSingleNoteResult(
      fileName ? fileName.replace(/\.[^.]+$/, '') : '',
      strippedRtf || '从 Word (.doc) 导入的医案',
      rtfImages,
      'DOC'
    );
  }

  const commentPayloadMatch = text.match(/<!--MUYUAN_JSON_START(?:-->)?\s*([\s\S]*?)\s*(?:<!--)?MUYUAN_JSON_END-->/);
  if (commentPayloadMatch?.[1]) {
    try {
      const parsed = JSON.parse(commentPayloadMatch[1]);
      if (Array.isArray(parsed.patients) && Array.isArray(parsed.visits)) {
        const normalizedVisits = (parsed.visits as VisitRecord[]).map(normalizeVisitRecord);
        const importedFormulas = normalizeImportedFormulas(parsed.customFormulas);
        return {
          mode: 'structured',
          patients: parsed.patients,
          visits: normalizedVisits,
          customFormulas: importedFormulas,
          imageCount: countImages(normalizedVisits, importedFormulas),
          sourceFormat: ext ? ext.toUpperCase() : 'TXT/MD',
        };
      }
    } catch {
      // fall through
    }
  }

  const htmlPayloadMatch = text.match(/<script[^>]*id=["']muyuan-ehr-payload["'][^>]*>([\s\S]*?)<\/script>/i);
  if (htmlPayloadMatch?.[1]) {
    try {
      const decoded = htmlPayloadMatch[1].replace(/\\u003c/g, '<');
      const parsed = JSON.parse(decoded);
      if (Array.isArray(parsed.patients) && Array.isArray(parsed.visits)) {
        const normalizedVisits = (parsed.visits as VisitRecord[]).map(normalizeVisitRecord);
        const importedFormulas = normalizeImportedFormulas(parsed.customFormulas);
        return {
          mode: 'structured',
          patients: parsed.patients,
          visits: normalizedVisits,
          customFormulas: importedFormulas,
          imageCount: countImages(normalizedVisits, importedFormulas),
          sourceFormat: ext === 'doc' ? 'DOC' : 'HTML',
        };
      }
    } catch {
      // fall through
    }
  }

  // 2c. Dedicated CSV / TSV helper (runs before TXT/HTML fallbacks for .csv/.tsv or delimited table headers)
  const isCsvExt = ext === 'csv' || ext === 'tsv';
  const hasCsvDelimiter = text.includes(',') || text.includes('\t') || text.includes(';');
  const firstHeaderSample = text.split(/\r?\n/).slice(0, 6).join('\n');
  const hasPatientCsvHeader =
    /(?:患者姓名|病人姓名|姓名|患者ID|病历号)/.test(firstHeaderSample) &&
    /(?:就诊日期|看诊日期|诊疗记录|处方用药与医嘱|主诉|诊断|处方|药味|性别|年龄|电话|手机|联系方式|病历|病情|建档日期|患者ID)/.test(firstHeaderSample);
  const hasFormulaCsvHeader =
    text.includes(CSV_FORMULAS_MARKER) ||
    (/(?:方名|方剂名称|方剂ID)/.test(firstHeaderSample) && /(?:组成|主治|分类|用法|来源|方剂图片)/.test(firstHeaderSample));

  const tryParseCsvImport = (): ParsedImportResult | null => {
    const markerLineMatch = text.match(
      new RegExp(`^"?${CSV_FORMULAS_MARKER}"?(?:[,;\\t]*)(?:\\r?\\n|$)`, 'm')
    );
    const hasEmbeddedFormulasBlock = Boolean(markerLineMatch && markerLineMatch.index !== undefined);
    const mainCsvText = hasEmbeddedFormulasBlock
      ? text.slice(0, markerLineMatch!.index!).trim()
      : !hasPatientCsvHeader && hasFormulaCsvHeader
      ? ''
      : text;
    const formulasCsvText = hasEmbeddedFormulasBlock
      ? text.slice(markerLineMatch!.index! + markerLineMatch![0].length).trim()
      : !hasPatientCsvHeader && hasFormulaCsvHeader
      ? text
      : '';

    const findHeaderIdx = (rowsList: string[][], patterns: string[]): number => {
      const scanLimit = Math.min(rowsList.length, 6);
      let bestIdx = 0;
      let bestScore = -1;
      for (let i = 0; i < scanLimit; i++) {
        const cleanedCells = rowsList[i].map((c) => c.replace(/^\uFEFF/, '').trim());
        const exactHits = patterns.filter((p) => cleanedCells.includes(p)).length;
        const partialHits = patterns.filter((p) => cleanedCells.some((c) => c.includes(p))).length;
        const multiColBonus = cleanedCells.length >= 2 ? 10 : 0;
        const score = multiColBonus + exactHits * 3 + partialHits;
        if (partialHits > 0 && score > bestScore) {
          bestScore = score;
          bestIdx = i;
        }
      }
      return bestIdx;
    };

    const importedFormulas: FormulaTemplate[] = [];
    if (formulasCsvText) {
      const fRows = parseCsvRows(formulasCsvText);
      const fHeaderRowIdx = findHeaderIdx(fRows, ['方剂ID', '方名', '方剂名称']);
      if (fRows.length > fHeaderRowIdx + 1) {
        const fHeader = fRows[fHeaderRowIdx].map((h) => h.replace(/^\uFEFF/, '').trim());
        const fIdx = (...names: string[]) => {
          for (const name of names) {
            const exact = fHeader.findIndex((h) => h === name);
            if (exact !== -1) return exact;
          }
          for (const name of names) {
            const partial = fHeader.findIndex(
              (h) => h.includes(name) && !(name === '方剂图片' && h.includes('数量'))
            );
            if (partial !== -1) return partial;
          }
          return -1;
        };
        const iFid = fIdx('方剂ID');
        const iName = fIdx('方名', '方剂名称');
        const iCat = fIdx('分类', '类别');
        const iSrc = fIdx('来源', '出处');
        const iComp = fIdx('组成', '药味');
        const iInd = fIdx('主治', '功效');
        const iUsage = fIdx('用法', '煎服法');
        const iContra = fIdx('禁忌', '注意');
        const iOrig = fIdx('原文', '备注');
        const iRawDosage = fIdx('原方剂量');
        const iModernDosage = fIdx('现代折算剂量', '现代折算');
        const iImgs = fIdx('方剂图片Base64', '图片Base64', '方剂图片');
        const iCreated = fIdx('创建时间');
        const iUpdated = fIdx('更新时间');

        for (let r = fHeaderRowIdx + 1; r < fRows.length; r++) {
          const cols = fRows[r];
          if (!cols || cols.every((c) => !c.trim())) continue;
          const rawImgStr = iImgs !== -1 ? cols[iImgs] || '' : '';
          const imgs = rawImgStr ? extractCsvImages(rawImgStr) : [];
          const nameVal = iName !== -1 ? (cols[iName] || '').trim() : '';
          if (!nameVal && imgs.length === 0) continue;
          importedFormulas.push(
            normalizeFormulaTemplate(
              {
                id: iFid !== -1 ? cols[iFid]?.trim() : undefined,
                name: nameVal,
                category: iCat !== -1 ? cols[iCat]?.trim() : '自拟方',
                source: iSrc !== -1 ? cols[iSrc]?.trim() : 'CSV导入',
                composition: iComp !== -1 ? parseHerbComposition(cols[iComp]) : [],
                indication: iInd !== -1 ? cols[iInd]?.trim() : '',
                usage: iUsage !== -1 ? cols[iUsage]?.trim() : '',
                contraindication: iContra !== -1 ? cols[iContra]?.trim() : '',
                originalText: iOrig !== -1 ? cols[iOrig]?.trim() : '',
                rawDosage: iRawDosage !== -1 ? cols[iRawDosage]?.trim() : '',
                modernDosage: iModernDosage !== -1 ? cols[iModernDosage]?.trim() : '',
                images: imgs,
                createdAt: iCreated !== -1 && Number(cols[iCreated]) ? Number(cols[iCreated]) : undefined,
                updatedAt: iUpdated !== -1 && Number(cols[iUpdated]) ? Number(cols[iUpdated]) : undefined,
                isCustom: true,
              },
              r - fHeaderRowIdx - 1
            )
          );
        }
      }
    }

    const rows = mainCsvText ? parseCsvRows(mainCsvText) : [];
    const headerRowIdx =
      rows.length > 0 ? findHeaderIdx(rows, ['患者ID', '患者姓名', '病人姓名', '姓名', '就诊日期', '诊疗记录']) : 0;
    if (rows.length > headerRowIdx + 1) {
      const header = rows[headerRowIdx].map((h) => h.replace(/^\uFEFF/, '').trim());
      const colIdxAny = (
        names: string[],
        exclude?: (headerCell: string) => boolean
      ) => {
        for (const name of names) {
          const exact = header.findIndex((h) => h === name && (!exclude || !exclude(h)));
          if (exact !== -1) return exact;
        }
        for (const name of names) {
          const partial = header.findIndex((h) => h.includes(name) && (!exclude || !exclude(h)));
          if (partial !== -1) return partial;
        }
        return -1;
      };
      const idxPid = colIdxAny(['患者ID', '病历号']);
      const idxName = colIdxAny(['患者姓名', '病人姓名', '姓名', '患者', '病人', 'name'], (h) => h.includes('ID'));
      const idxGender = colIdxAny(['性别', 'gender']);
      const idxAge = colIdxAny(['年龄', 'age']);
      const idxPhone = colIdxAny(['电话', '手机号', '手机', '联系方式', 'phone']);
      const idxPinyin = colIdxAny(['拼音', 'pinyin']);
      const idxTags = colIdxAny(['标签', '临床标签', 'tags']);
      const idxAllergy = colIdxAny(['过敏史', '过敏']);
      const idxAddress = colIdxAny(['家庭住址', '住址', '地址']);
      const idxFirstVisit = colIdxAny(['建档日期', '首诊日期']);

      const idxVid = colIdxAny(['医案ID', '就诊ID']);
      const idxDate = colIdxAny(['就诊日期', '看诊日期', '日期'], (h) => h.includes('建档') || h.includes('首诊'));
      const idxType = colIdxAny(['就诊类型', '类型']);

      // New 3-section columns (+ flexible aliases)
      const idxExam = colIdxAny(['诊疗记录', '现病史', '病情记录', '病情', '病历内容', '病历'], (h) => h.includes('图片'));
      const idxRx = colIdxAny(['处方用药与医嘱', '处方内容', '处方用药', '处方', '方药'], (h) => h.includes('图片'));
      const idxAdvice = colIdxAny(['患者备注', '备注', '医嘱', '注意事项'], (h) => h.includes('处方用药'));
      const idxExamImgs = colIdxAny(['诊疗图片Base64', '诊疗图片', '检查图片'], (h) => h.includes('数量'));
      const idxRxImgs = colIdxAny(['处方图片Base64', '处方图片'], (h) => h.includes('数量'));

      // Legacy fallback columns
      const idxChief = colIdxAny(['主诉']);
      const idxDiag = colIdxAny(['中医诊断', '诊断']);
      const idxSyn = colIdxAny(['中医证候', '证候']);
      const idxPatho = colIdxAny(['病机分析', '病机']);
      const idxFormula = colIdxAny(['方剂名称', '方剂']);
      const idxDoses = colIdxAny(['剂数']);
      const idxHerbs = colIdxAny(['药味组成', '药味明细', '药味']);
      const idxUsage = colIdxAny(['煎服法', '用法']);
      const idxImgs = colIdxAny(['图片Base64', '附图', '图片'], (h) => h.includes('数量'));

      if (idxName !== -1 || idxPid !== -1 || idxExam !== -1 || idxRx !== -1) {
        const patientMap = new Map<string, Patient>();
        const parsedVisits: VisitRecord[] = [];
        const today = getDateStamp();

        for (let r = headerRowIdx + 1; r < rows.length; r++) {
          const cols = rows[r];
          if (!cols || cols.every((c) => !c.trim())) continue;
          const pNameRaw = idxName !== -1 ? (cols[idxName] || '').trim() : '';
          const pId = (idxPid !== -1 && cols[idxPid]?.trim()) || '';
          const pName = pNameRaw || pId || `CSV患者_${r}`;
          const mapKey = pId || pName;
          let patient = patientMap.get(mapKey);
          const tagsRaw = idxTags !== -1 ? (cols[idxTags] || '').trim() : '';
          const parsedTags =
            idxTags !== -1
              ? tagsRaw && tagsRaw !== '无'
                ? tagsRaw.split(/[|｜,，;；]/).map((t) => t.trim()).filter(Boolean)
                : []
              : ['CSV导入'];
          const phoneVal = idxPhone !== -1 ? (cols[idxPhone] || '').trim() : '';
          const pinyinVal = idxPinyin !== -1 ? (cols[idxPinyin] || '').trim() : '';
          const allergyVal = idxAllergy !== -1 ? (cols[idxAllergy] || '').trim() : undefined;
          const addressVal = idxAddress !== -1 ? (cols[idxAddress] || '').trim() : undefined;
          const firstVisitVal = idxFirstVisit !== -1 ? (cols[idxFirstVisit] || '').trim() : '';
          const rawAge = idxAge !== -1 ? (cols[idxAge] || '').trim() : '';
          const ageVal = rawAge !== '' && !Number.isNaN(Number(rawAge)) ? Number(rawAge) : 40;

          if (!patient) {
            patient = {
              id: pId || `p-csv-${Date.now()}-${r}`,
              name: pName,
              gender: idxGender !== -1 && (cols[idxGender] || '').trim() === '女' ? '女' : '男',
              age: ageVal,
              phone: phoneVal,
              pinyin: pinyinVal || pName.toLowerCase(),
              firstVisitDate: firstVisitVal || today,
              tags: parsedTags,
              ...(allergyVal !== undefined ? { allergies: allergyVal } : {}),
              ...(addressVal !== undefined ? { address: addressVal } : {}),
            };
            patientMap.set(mapKey, patient);
          } else {
            if (!patient.phone && phoneVal) patient.phone = phoneVal;
            if (!patient.allergies && allergyVal) patient.allergies = allergyVal;
            if (!patient.address && addressVal) patient.address = addressVal;
            if (patient.tags.length === 0 && parsedTags.length > 0) patient.tags = parsedTags;
          }

          let examImgs: string[] = [];
          let rxImgs: string[] = [];
          if (idxExamImgs !== -1 || idxRxImgs !== -1) {
            if (idxExamImgs !== -1 && cols[idxExamImgs]) {
              examImgs = extractCsvImages(cols[idxExamImgs]);
            }
            if (idxRxImgs !== -1 && cols[idxRxImgs]) {
              rxImgs = extractCsvImages(cols[idxRxImgs]);
            }
          } else {
            const rawImgCell = idxImgs !== -1 ? cols[idxImgs] || '' : cols.join('\n');
            examImgs = extractCsvImages(rawImgCell);
          }
          const allImgs = Array.from(new Set([...examImgs, ...rxImgs]));

          const rawVid = idxVid !== -1 ? (cols[idxVid] || '').trim() : '';
          const rawDate = idxDate !== -1 ? (cols[idxDate] || '').trim() : '';
          const examContentRaw = idxExam !== -1 ? (cols[idxExam] || '').trim() : '';
          const examContent = examContentRaw === '无' ? '' : examContentRaw;
          const rxContentRaw = idxRx !== -1 ? (cols[idxRx] || '').trim() : '';
          const rawRxContent = rxContentRaw === '无' ? '' : rxContentRaw;
          const explicitAdvice = idxAdvice !== -1 ? (cols[idxAdvice] || '').trim() : '';
          const splitRx = splitPrescriptionAndAdvice(rawRxContent, explicitAdvice);
          const chiefVal = idxChief !== -1 ? (cols[idxChief] || '').trim() : '';
          const diagVal = idxDiag !== -1 ? (cols[idxDiag] || '').trim() : '';
          const pathoVal = idxPatho !== -1 ? (cols[idxPatho] || '').trim() : '';
          const formulaVal = idxFormula !== -1 ? (cols[idxFormula] || '').trim() : '';
          const herbsRaw = idxHerbs !== -1 ? (cols[idxHerbs] || '').trim() : '';
          const usageVal = idxUsage !== -1 ? (cols[idxUsage] || '').trim() : '';

          // Skip visit creation for zero-visit archived patient rows
          const hasVisitData = Boolean(
            rawVid ||
              rawDate ||
              examContent ||
              splitRx.prescription ||
              splitRx.advice ||
              chiefVal ||
              diagVal ||
              pathoVal ||
              formulaVal ||
              herbsRaw ||
              allImgs.length > 0
          );
          if (!hasVisitData) continue;

          const herbs = herbsRaw
            .split(/[|;；]/)
            .map((s) => s.trim())
            .filter(Boolean)
            .map((item) => {
              const [namePart, ...rest] = item.split(':');
              if (rest.length > 0) {
                return { name: namePart.trim(), dosage: rest.join(':').trim() };
              }
              const m = item.match(/^([^\d\s]+)\s*(.*)$/);
              return { name: m?.[1] || item, dosage: m?.[2] || '10g' };
            });

          parsedVisits.push(
            normalizeVisitRecord({
              id: rawVid || `v-csv-${Date.now()}-${r}`,
              patientId: patient.id,
              patientName: patient.name,
              date: rawDate || `${today} 12:00`,
              visitType: idxType !== -1 && (cols[idxType] || '').trim() === '初诊' ? '初诊' : '复诊',
              wangZhen: { complexion: '', spirit: '', tongueBody: '', tongueCoat: '' },
              wenZhen: { voice: '', breath: '' },
              wenZhenInquiry: {
                chiefComplaint: examContent ? '' : chiefVal,
                presentIllness: cleanLegacyExamText(examContent),
                coldHeat: '',
                sweat: '',
                headBody: '',
                dietDigest: '',
                sleep: '',
                stoolsUrine: '',
              },
              qieZhen: { pulse: '' },
              diagnosis: diagVal,
              syndrome: idxSyn !== -1 ? (cols[idxSyn] || '').trim() : '',
              pathogenesis: pathoVal,
              formulaName: splitRx.prescription ? '' : formulaVal,
              herbs,
              dosesCount: idxDoses !== -1 ? parseInt((cols[idxDoses] || '').trim() || '0', 10) || 0 : 0,
              usage: usageVal,
              advice: splitRx.advice,
              customContent: cleanLegacyPrescriptionText(splitRx.prescription),
              images: allImgs,
              sectionImages: {
                exam: examImgs,
                prescription: rxImgs,
              },
            })
          );
        }

        const parsedPatients = Array.from(patientMap.values());
        return {
          mode: 'structured',
          patients: parsedPatients,
          visits: parsedVisits,
          customFormulas: importedFormulas,
          imageCount: countImages(parsedVisits, importedFormulas),
          sourceFormat: 'CSV',
        };
      }
    }

    // Handle formula-only CSV files cleanly (never wipe patients/visits)
    if (importedFormulas.length > 0) {
      return {
        mode: 'structured',
        patients: [],
        visits: [],
        customFormulas: importedFormulas,
        imageCount: countFormulaImages(importedFormulas),
        sourceFormat: 'CSV方剂',
      };
    }

    return null;
  };

  if (isCsvExt || (hasCsvDelimiter && (hasPatientCsvHeader || hasFormulaCsvHeader))) {
    const csvParsed = tryParseCsvImport();
    if (csvParsed) return csvParsed;
  }

  // 2d. Structured plain-text TXT fallback (if embedded JSON block was stripped or edited manually)
  if (!isCsvExt && (text.includes('[患者档案]') || text.includes('[自拟方剂]'))) {
    const formulaSectionIdx = text.indexOf('[自拟方剂]');
    const patientSectionText =
      formulaSectionIdx >= 0 ? text.slice(0, formulaSectionIdx) : text;
    const formulaSectionText =
      formulaSectionIdx >= 0 ? text.slice(formulaSectionIdx) : '';
    const importedFormulas = formulaSectionText
      ? parseFormulaFileContent(formulaSectionText, fileName)
      : [];

    const blocks = patientSectionText.includes('[患者档案]')
      ? patientSectionText.split(/(?=\[患者档案\])/).filter((b) => b.includes('[患者档案]'))
      : [];
    const parsedPatients: Patient[] = [];
    const parsedVisits: VisitRecord[] = [];
    const today = getDateStamp();

    blocks.forEach((block, bIdx) => {
      const pLineMatch = block.match(/\[患者档案\]\s*姓名[：:]\s*([^|\n]+)(?:\|\s*性别[：:]\s*([^|\n]+))?(?:\|\s*年龄[：:]\s*(\d+))?(?:\|\s*电话[：:]\s*([^\n|]+))?/);
      const pName = (pLineMatch?.[1] || '').trim() || `TXT患者_${bIdx + 1}`;
      const pGender: '男' | '女' = (pLineMatch?.[2] || '').trim() === '女' ? '女' : '男';
      const rawAgeTxt = pLineMatch?.[3]?.trim();
      const parsedAgeTxt = rawAgeTxt !== undefined && rawAgeTxt !== '' ? parseInt(rawAgeTxt, 10) : NaN;
      const pAge = !Number.isNaN(parsedAgeTxt) ? parsedAgeTxt : 40;
      const pPhoneRaw = (pLineMatch?.[4] || '').trim();
      const pPhone = pPhoneRaw === '无' ? '' : pPhoneRaw;

      const metaMatch = block.match(/标签[：:]\s*([^|\n]*)(?:\|\s*过敏史[：:]\s*([^|\n]*))?(?:\|\s*住址[：:]\s*([^|\n]*))?(?:\|\s*建档日期[：:]\s*([^\n|]*))?/);
      const tagsRaw = (metaMatch?.[1] || '').trim();
      const tags = tagsRaw && tagsRaw !== '无' ? tagsRaw.split(/[,，|｜]/).map((t) => t.trim()).filter(Boolean) : ['TXT导入'];
      const allergiesRaw = (metaMatch?.[2] || '').trim();
      const addressRaw = (metaMatch?.[3] || '').trim();
      const firstVisitRaw = (metaMatch?.[4] || '').trim();

      const pid = `p-txt-${Date.now()}-${bIdx}`;
      parsedPatients.push({
        id: pid,
        name: pName,
        gender: pGender,
        age: pAge,
        phone: pPhone,
        pinyin: pName.toLowerCase(),
        firstVisitDate: firstVisitRaw && firstVisitRaw !== '无' ? firstVisitRaw : today,
        tags,
        allergies: allergiesRaw && allergiesRaw !== '无' ? allergiesRaw : undefined,
        address: addressRaw && addressRaw !== '无' ? addressRaw : undefined,
      });

      const visitChunks = block.split(/(?=\[就诊记录\])/).slice(1);
      visitChunks.forEach((vChunk, vIdx) => {
        const cleanChunk = vChunk.replace(/\n={10,}[\s\S]*$/m, '');
        const vHead = cleanChunk.match(/\[就诊记录\]\s*就诊日期[：:]\s*([^|\n]+)(?:\|\s*类型[：:]\s*([^|\n]+))?(?:\|\s*医案ID[：:]\s*([^\n|]+))?/);
        const vDate = (vHead?.[1] || '').trim() || `${today} 12:00`;
        const vType: '初诊' | '复诊' = (vHead?.[2] || '').trim() === '初诊' ? '初诊' : '复诊';
        const vId = (vHead?.[3] || '').trim() || `v-txt-${Date.now()}-${bIdx}-${vIdx}`;

        const lines = cleanChunk.split(/\r?\n/).slice(1);
        let section: 'none' | 'exam' | 'rx' | 'advice' = 'none';
        const examLines: string[] = [];
        const rxLines: string[] = [];
        const adviceLines: string[] = [];
        const examImgs: string[] = [];
        const rxImgs: string[] = [];

        lines.forEach((rawLine) => {
          const line = rawLine.trim();
          if (!line) return;
          if (/^\[诊疗记录(\+图片导入)?\]$/.test(line)) {
            section = 'exam';
            return;
          }
          if (/^\[处方用药与医嘱(文字\+图片导入)?\]$/.test(line)) {
            section = 'rx';
            return;
          }
          if (/^\[患者备注\]$/.test(line)) {
            section = 'advice';
            return;
          }
          if (line.startsWith('[EXAM_IMAGE]:')) {
            const imgs = extractBase64Images(line).images;
            examImgs.push(...imgs);
            return;
          }
          if (line.startsWith('[RX_IMAGE]:')) {
            const imgs = extractBase64Images(line).images;
            rxImgs.push(...imgs);
            return;
          }
          if (/^(诊疗图片|处方图片)（.*共\s*\d+\s*张）[:：]?$/.test(line)) {
            return;
          }
          if (section === 'exam') examLines.push(line);
          else if (section === 'rx') rxLines.push(line);
          else if (section === 'advice') adviceLines.push(line);
        });

        const examText = cleanDummyValue(examLines.join('\n'), ['无']);
        const rawRxText = cleanDummyValue(rxLines.join('\n'), ['无']);
        const splitRx = splitPrescriptionAndAdvice(rawRxText, adviceLines.join('\n'));
        const uniqExamImgs = Array.from(new Set(examImgs));
        const uniqRxImgs = Array.from(new Set(rxImgs));
        const allImgs = Array.from(new Set([...uniqExamImgs, ...uniqRxImgs]));

        parsedVisits.push(
          normalizeVisitRecord({
            id: vId,
            patientId: pid,
            patientName: pName,
            date: vDate,
            visitType: vType,
            wangZhen: { complexion: '', spirit: '', tongueBody: '', tongueCoat: '' },
            wenZhen: { voice: '', breath: '' },
            wenZhenInquiry: {
              chiefComplaint: '',
              presentIllness: cleanLegacyExamText(examText),
              coldHeat: '',
              sweat: '',
              headBody: '',
              dietDigest: '',
              sleep: '',
              stoolsUrine: '',
            },
            qieZhen: { pulse: '' },
            diagnosis: '',
            syndrome: '',
            pathogenesis: '',
            formulaName: '',
            herbs: [],
            dosesCount: 0,
            usage: '',
            advice: splitRx.advice,
            customContent: cleanLegacyPrescriptionText(splitRx.prescription),
            images: allImgs,
            sectionImages: {
              exam: uniqExamImgs,
              prescription: uniqRxImgs,
            },
          })
        );
      });
    });

    if (parsedPatients.length > 0 || importedFormulas.length > 0) {
      return {
        mode: 'structured',
        patients: parsedPatients,
        visits: parsedVisits,
        customFormulas: importedFormulas,
        imageCount: countImages(parsedVisits, importedFormulas),
        sourceFormat: 'TXT',
      };
    }
  }

  // 4. HTML or HTML-based .doc external file
  if (ext === 'html' || ext === 'htm' || ext === 'doc' || text.startsWith('<html') || text.startsWith('<!DOCTYPE')) {
    const doc = new DOMParser().parseFromString(text, 'text/html');
    const imgs: string[] = [];
    doc.querySelectorAll('img').forEach((imgEl) => {
      const src = imgEl.getAttribute('src') || '';
      if (src.startsWith('data:image/')) {
        imgs.push(src);
      }
    });
    const plainText = (doc.body?.textContent || '').replace(/\s+\n/g, '\n').trim();
    const fallbackExtract = extractBase64Images(text);
    const allImgs = Array.from(new Set([...imgs, ...fallbackExtract.images]));
    return buildSingleNoteResult(
      fileName ? fileName.replace(/\.[^.]+$/, '') : '',
      cleanLegacyExamText(plainText || fallbackExtract.cleanText),
      allImgs,
      ext === 'doc' ? 'DOC' : 'HTML'
    );
  }

  // 5. Fallback for external TXT / MD
  const { cleanText, images } = extractBase64Images(text);
  return buildSingleNoteResult(
    fileName ? fileName.replace(/\.[^.]+$/, '') : '',
    cleanLegacyExamText(cleanText),
    images,
    ext ? ext.toUpperCase() : 'TXT/MD'
  );
};

// Parse binary files (.zip, .enc.zip, .xlsx, .xls, .docx) including partitioned 3-section data & embedded images
export const parseBinaryFileImport = async (
  file: File,
  options?: { includeCustomFormulas?: boolean; passphrase?: string }
): Promise<ParsedImportResult> => {
  const ext = file.name.split('.').pop()?.toLowerCase() || '';

  // 0. Unified SQLite + Assets ZIP bundle (.zip / .enc.zip: app.db + assets/* + manifest.json)
  if (ext === 'zip') {
    const isEncrypted = await isEncryptedBinaryBlob(file);
    const zipSourceBlob = isEncrypted
      ? await decryptBlobWithPassphrase(file, (options?.passphrase || '').trim())
      : file;
    const { storageApi } = await import('./storageApi');
    const res = await storageApi.importZipBundle(zipSourceBlob, {
      includeCustomFormulas: options?.includeCustomFormulas !== false,
    });
    const visits = res.visits.map(normalizeVisitRecord);
    const customFormulas = normalizeImportedFormulas(res.customFormulas || []);
    const imgCount =
      visits.reduce((sum, v) => sum + (v.images?.length || 0), 0) +
      countFormulaImages(customFormulas);
    return {
      mode: 'structured',
      patients: res.patients,
      visits,
      customFormulas,
      imageCount: imgCount,
      sourceFormat: isEncrypted ? '加密ZIP混合包(AES+DB+Assets)' : 'ZIP混合包(DB+Assets)',
      zipVerification: {
        verifiedAssetCount: res.verifiedAssetCount,
        corruptedAssetCount: res.corruptedAssetCount,
        missingAssetCount: res.missingAssetCount,
        migratedFromVersion: res.migratedFromVersion,
        encrypted: isEncrypted,
      },
    };
  }

  // 1. Excel (.xlsx / .xls)
  if (ext === 'xlsx' || ext === 'xls') {
    const buffer = await file.arrayBuffer();
    const wb = XLSX.read(buffer, { type: 'array' });

    // Reassemble chunked images from 诊疗图片数据 sheet (preserving 所属板块)
    const visitImagesMap = new Map<string, { exam: string[]; prescription: string[] }>();
    const imgSheet = wb.Sheets['诊疗图片数据'];
    if (imgSheet) {
      const imgRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(imgSheet);
      imgRows.forEach((row) => {
        const visitId = String(row['医案ID'] || '').trim();
        const totalChunks = Number(row['分片总数'] || 0);
        if (!visitId || totalChunks <= 0) return;
        let fullBase64 = '';
        for (let c = 1; c <= totalChunks; c++) {
          fullBase64 += String(row[`数据分片_${c}`] || '');
        }
        if (fullBase64.startsWith('data:image/')) {
          const entry = visitImagesMap.get(visitId) || { exam: [], prescription: [] };
          const sec = String(row['所属板块'] || '').trim();
          if (sec.includes('处方')) {
            entry.prescription.push(fullBase64);
          } else {
            entry.exam.push(fullBase64);
          }
          visitImagesMap.set(visitId, entry);
        }
      });
    }

    // Read 患者档案 sheet if present
    const patientMapById = new Map<string, Patient>();
    const patientSheet = wb.Sheets['患者档案'];
    if (patientSheet) {
      const pRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(patientSheet);
      pRows.forEach((row, idx) => {
        const name = String(row['姓名'] || '').trim();
        if (!name) return;
        const id = String(row['患者ID'] || `p-xlsx-${Date.now()}-${idx}`);
        const parsedXlsxAge =
          row['年龄'] !== undefined && row['年龄'] !== '' && !Number.isNaN(Number(row['年龄']))
            ? Number(row['年龄'])
            : 40;
        patientMapById.set(id, {
          id,
          name,
          gender: row['性别'] === '女' ? '女' : '男',
          age: parsedXlsxAge,
          phone: String(row['电话'] || ''),
          pinyin: String(row['拼音'] || name.toLowerCase()),
          firstVisitDate: String(row['建档日期'] || getDateStamp()),
          tags: String(row['临床标签'] || 'Excel导入').split(/[,，]/).filter(Boolean),
          allergies: String(row['过敏史'] || ''),
          address: String(row['家庭住址'] || ''),
        });
      });
    }

    // Read 医案明细 or first sheet
    const visitSheetName = wb.Sheets['医案明细'] ? '医案明细' : wb.SheetNames[0];
    const vSheet = wb.Sheets[visitSheetName];
    const vRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(vSheet);
    const parsedVisits: VisitRecord[] = [];
    const today = getDateStamp();

    vRows.forEach((row, idx) => {
      const pName = String(row['患者姓名'] || row['姓名'] || '').trim();
      const examTextRaw = String(row['诊疗记录'] || '').trim();
      const rxTextRaw = String(row['处方用药与医嘱'] || '').trim();
      if (!pName && !row['主诉'] && !row['中医诊断'] && !examTextRaw && !rxTextRaw) return;

      const pId = String(row['患者ID'] || `p-xlsx-auto-${Date.now()}-${idx}`);
      if (!patientMapById.has(pId)) {
        const parsedRowAge =
          row['年龄'] !== undefined && row['年龄'] !== '' && !Number.isNaN(Number(row['年龄']))
            ? Number(row['年龄'])
            : 40;
        patientMapById.set(pId, {
          id: pId,
          name: pName || `Excel患者_${idx + 1}`,
          gender: row['性别'] === '女' ? '女' : '男',
          age: parsedRowAge,
          phone: String(row['电话'] || ''),
          pinyin: (pName || 'excel').toLowerCase(),
          firstVisitDate: today,
          tags: ['Excel导入'],
        });
      }

      const vId = String(row['医案ID'] || `v-xlsx-${Date.now()}-${idx}`);
      const herbsRaw = String(row['药味组成'] || row['药味明细'] || '');
      const herbs = herbsRaw
        .split(/[|;；]/)
        .map((s) => s.trim())
        .filter(Boolean)
        .map((item) => {
          const [namePart, ...rest] = item.split(':');
          if (rest.length > 0) {
            return { name: namePart.trim(), dosage: rest.join(':').trim() };
          }
          const m = item.match(/^([^\d\s]+)\s*(.*)$/);
          return { name: m?.[1] || item, dosage: m?.[2] || '10g' };
        });

      const secImgs = visitImagesMap.get(vId) || { exam: [], prescription: [] };
      const allImgs = Array.from(new Set([...secImgs.exam, ...secImgs.prescription]));

      const examText = examTextRaw === '无' ? '' : examTextRaw;
      const rxText = rxTextRaw === '无' ? '' : rxTextRaw;
      const explicitAdvice = String(row['患者备注'] || row['医嘱'] || '').trim();
      const splitRx = splitPrescriptionAndAdvice(rxText, explicitAdvice);

      parsedVisits.push(
        normalizeVisitRecord({
          id: vId,
          patientId: pId,
          patientName: patientMapById.get(pId)!.name,
          date: String(row['就诊日期'] || `${today} 12:00`),
          visitType: row['就诊类型'] === '初诊' ? '初诊' : '复诊',
          wangZhen: {
            complexion: String(row['望诊_面色'] || ''),
            spirit: String(row['望诊_神态'] || ''),
            tongueBody: String(row['望诊_舌质'] || ''),
            tongueCoat: String(row['望诊_舌苔'] || ''),
            customNote: String(row['望诊_自定义补充'] || ''),
          },
          wenZhen: {
            voice: String(row['闻诊_语音'] || ''),
            breath: String(row['闻诊_呼吸'] || ''),
            customNote: String(row['闻诊_自定义补充'] || ''),
          },
          wenZhenInquiry: {
            chiefComplaint: examText ? '' : String(row['主诉'] || ''),
            presentIllness: cleanLegacyExamText(examText || String(row['现病史'] || '')),
            coldHeat: String(row['问诊_寒热'] || ''),
            sweat: String(row['问诊_汗出'] || ''),
            headBody: '',
            dietDigest: String(row['问诊_饮食'] || ''),
            sleep: String(row['问诊_睡眠'] || ''),
            stoolsUrine: '',
            customNote: String(row['问诊_自定义补充'] || ''),
          },
          qieZhen: {
            pulse: String(row['切诊_脉象'] || ''),
            abdomen: String(row['切诊_腹诊'] || ''),
            customNote: String(row['切诊_自定义补充'] || ''),
          },
          diagnosis: String(row['中医诊断'] || row['诊断'] || ''),
          syndrome: String(row['中医证候'] || row['证候'] || ''),
          pathogenesis: String(row['病机分析'] || ''),
          formulaName: splitRx.prescription ? '' : String(row['方剂名称'] || row['处方'] || ''),
          herbs,
          dosesCount: Number(row['剂数']) || 0,
          usage: String(row['煎服法'] || ''),
          advice: splitRx.advice,
          customContent: cleanLegacyPrescriptionText(splitRx.prescription || String(row['医生自由随记'] || '')),
          images: allImgs,
          sectionImages: secImgs,
        })
      );
    });

    // Reassemble chunked formula images from 方剂图片数据 sheet
    const formulaImagesMap = new Map<string, string[]>();
    const formulaImgSheet = wb.Sheets['方剂图片数据'];
    if (formulaImgSheet) {
      const fImgRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(formulaImgSheet);
      fImgRows.forEach((row) => {
        const fid = String(row['方剂ID'] || '').trim();
        const totalChunks = Number(row['分片总数'] || 0);
        if (!fid || totalChunks <= 0) return;
        let fullBase64 = '';
        for (let c = 1; c <= totalChunks; c++) {
          fullBase64 += String(row[`数据分片_${c}`] || '');
        }
        if (fullBase64.startsWith('data:image/')) {
          const list = formulaImagesMap.get(fid) || [];
          list.push(fullBase64);
          formulaImagesMap.set(fid, list);
        }
      });
    }

    // Read 自拟与导入方剂 sheet if present
    const importedFormulas: FormulaTemplate[] = [];
    const formulaSheet = wb.Sheets['自拟与导入方剂'];
    if (formulaSheet) {
      const fRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(formulaSheet);
      fRows.forEach((row, idx) => {
        const name = String(row['方名'] || row['方剂名称'] || '').trim();
        const fid = String(row['方剂ID'] || '').trim();
        const imgs = fid ? formulaImagesMap.get(fid) || [] : [];
        if (!name && imgs.length === 0) return;
        importedFormulas.push(
          normalizeFormulaTemplate(
            {
              id: fid || undefined,
              name,
              category: String(row['分类'] || '自拟方'),
              source: String(row['来源'] || 'Excel导入'),
              composition: parseHerbComposition(String(row['组成'] || '')),
              indication: String(row['主治'] || ''),
              usage: String(row['用法'] || ''),
              contraindication: String(row['禁忌'] || ''),
              originalText: String(row['原文'] || ''),
              images: imgs,
              createdAt: Number(row['创建时间']) || undefined,
              updatedAt: Number(row['更新时间']) || undefined,
              isCustom: true,
            },
            idx
          )
        );
      });
    }

    const allPatients = Array.from(patientMapById.values());
    return {
      mode: 'structured',
      patients: allPatients,
      visits: parsedVisits,
      customFormulas: importedFormulas,
      imageCount: countImages(parsedVisits, importedFormulas),
      sourceFormat: 'XLSX',
    };
  }

  // 2. Binary Word (.docx via JSZip: extracts word/document.xml text + relationships + word/media/* images)
  if (ext === 'docx') {
    const buffer = await file.arrayBuffer();
    const zip = await JSZip.loadAsync(buffer);

    // Map relationship IDs (rId -> word/media/xxx) so images align with their exact visit paragraphs
    const relsMap = new Map<string, string>();
    const relsFile = zip.file('word/_rels/document.xml.rels');
    if (relsFile) {
      const relsXml = await relsFile.async('string');
      const relsDoc = new DOMParser().parseFromString(relsXml, 'application/xml');
      const relEls = relsDoc.getElementsByTagName('Relationship');
      for (let i = 0; i < relEls.length; i++) {
        const id = relEls[i].getAttribute('Id') || '';
        const target = relEls[i].getAttribute('Target') || '';
        if (id && target) {
          const normalized = target.startsWith('/')
            ? target.slice(1)
            : target.startsWith('word/')
            ? target
            : `word/${target}`;
          relsMap.set(id, normalized);
        }
      }
    }

    // Load all media files in word/media/ as base64 data URLs
    const mediaUrlByPath = new Map<string, string>();
    const mediaFolder = zip.folder('word/media');
    if (mediaFolder) {
      const mediaEntries: { fullPath: string; name: string; fileObj: JSZip.JSZipObject }[] = [];
      mediaFolder.forEach((relativePath, fileObj) => {
        if (!fileObj.dir) {
          mediaEntries.push({ fullPath: `word/media/${relativePath}`, name: relativePath, fileObj });
        }
      });

      for (const entry of mediaEntries) {
        const mExt = entry.name.split('.').pop()?.toLowerCase() || 'png';
        const mime =
          mExt === 'jpg' || mExt === 'jpeg'
            ? 'image/jpeg'
            : mExt === 'webp'
            ? 'image/webp'
            : mExt === 'gif'
            ? 'image/gif'
            : mExt === 'bmp'
            ? 'image/bmp'
            : 'image/png';
        const base64 = await entry.fileObj.async('base64');
        mediaUrlByPath.set(entry.fullPath, `data:${mime};base64,${base64}`);
      }
    }

    interface DocxPara {
      text: string;
      images: string[];
    }
    const paragraphsData: DocxPara[] = [];
    const docXml = zip.file('word/document.xml');
    if (docXml) {
      const xmlStr = await docXml.async('string');
      const xmlDoc = new DOMParser().parseFromString(xmlStr, 'application/xml');
      const paragraphs = xmlDoc.getElementsByTagName('w:p');
      for (let i = 0; i < paragraphs.length; i++) {
        const pEl = paragraphs[i];
        const textNodes = pEl.getElementsByTagName('w:t');
        let line = '';
        for (let j = 0; j < textNodes.length; j++) {
          line += textNodes[j].textContent || '';
        }

        const pImages: string[] = [];
        const blips = pEl.getElementsByTagName('a:blip');
        for (let b = 0; b < blips.length; b++) {
          const rId = blips[b].getAttribute('r:embed') || blips[b].getAttribute('embed') || '';
          const targetPath = relsMap.get(rId);
          if (targetPath && mediaUrlByPath.has(targetPath)) {
            pImages.push(mediaUrlByPath.get(targetPath)!);
          }
        }

        if (line.trim() || pImages.length > 0) {
          paragraphsData.push({ text: line.trim(), images: pImages });
        }
      }
    }

    // Check if this .docx was exported in structured 沐源医话 format (tolerate optional legacy 1./2./3. prefixes)
    const stripOptDocxNum = (s: string) => s.replace(/^\d+[.、]\s*/, '').trim();
    const hasStructuredMarkers = paragraphsData.some((p) => {
      const clean = stripOptDocxNum(p.text);
      return (
        clean.startsWith('患者档案：') ||
        clean.startsWith('[就诊记录]') ||
        clean.startsWith('[自拟方剂]')
      );
    });

    if (hasStructuredMarkers) {
      const parsedPatients: Patient[] = [];
      const parsedVisits: VisitRecord[] = [];
      const parsedFormulas: FormulaTemplate[] = [];
      let currentPatient: Patient | null = null;
      let currentVisit: VisitRecord | null = null;
      let currentFormula: FormulaTemplate | null = null;
      let activeSection: 'exam' | 'exam_img' | 'rx' | 'rx_img' | null = null;
      let activeFormulaField: 'composition' | 'indication' | 'usage' | 'contraindication' | 'originalText' | 'img' | null = null;
      const today = getDateStamp();

      const parseKvPipe = (str: string) => {
        const map = new Map<string, string>();
        str.split('｜').forEach((seg) => {
          const idx = seg.indexOf('：');
          if (idx > 0) {
            map.set(seg.slice(0, idx).trim(), seg.slice(idx + 1).trim());
          }
        });
        return map;
      };

      for (const para of paragraphsData) {
        const line = stripOptDocxNum(para.text);
        if (line.startsWith('[自拟方剂]')) {
          const kv = parseKvPipe(line.replace('[自拟方剂]', '').trim());
          currentVisit = null;
          activeSection = null;
          currentFormula = normalizeFormulaTemplate(
            {
              id: kv.get('方剂ID') || undefined,
              name: kv.get('方名') || `自拟方_${parsedFormulas.length + 1}`,
              category: kv.get('分类') || '自拟方',
              source: kv.get('来源') || 'DOCX导入',
              composition: [],
              indication: '',
              images: [],
              isCustom: true,
            },
            parsedFormulas.length
          );
          parsedFormulas.push(currentFormula);
          activeFormulaField = null;
          continue;
        }

        if (currentFormula && !line.startsWith('患者档案：') && !line.startsWith('[就诊记录]')) {
          if (/^组成[：:]/.test(line)) {
            activeFormulaField = 'composition';
            const rem = line.replace(/^组成[：:]/, '').trim();
            if (rem) currentFormula.composition = parseHerbComposition(rem);
            continue;
          }
          if (/^主治[：:]/.test(line)) {
            activeFormulaField = 'indication';
            const rem = line.replace(/^主治[：:]/, '').trim();
            if (rem) currentFormula.indication = currentFormula.indication ? `${currentFormula.indication}\n${rem}` : rem;
            continue;
          }
          if (/^用法[：:]/.test(line)) {
            activeFormulaField = 'usage';
            const rem = line.replace(/^用法[：:]/, '').trim();
            if (rem) currentFormula.usage = currentFormula.usage ? `${currentFormula.usage}\n${rem}` : rem;
            continue;
          }
          if (/^禁忌[：:]/.test(line)) {
            activeFormulaField = 'contraindication';
            const rem = line.replace(/^禁忌[：:]/, '').trim();
            if (rem) currentFormula.contraindication = currentFormula.contraindication ? `${currentFormula.contraindication}\n${rem}` : rem;
            continue;
          }
          if (/^原文[：:]/.test(line)) {
            activeFormulaField = 'originalText';
            const rem = line.replace(/^原文[：:]/, '').trim();
            if (rem) currentFormula.originalText = currentFormula.originalText ? `${currentFormula.originalText}\n${rem}` : rem;
            continue;
          }
          if (/^方剂图片[（(：:]/.test(line)) {
            activeFormulaField = 'img';
            continue;
          }
          if (para.images.length > 0) {
            currentFormula.images = Array.from(new Set([...(currentFormula.images || []), ...para.images]));
            if (!line) continue;
          }
          if (activeFormulaField === 'composition' && line) {
            currentFormula.composition = [...currentFormula.composition, ...parseHerbComposition(line)];
            continue;
          }
          if (activeFormulaField === 'indication' && line) {
            currentFormula.indication = currentFormula.indication ? `${currentFormula.indication}\n${line}` : line;
            continue;
          }
          if (activeFormulaField === 'usage' && line) {
            currentFormula.usage = currentFormula.usage ? `${currentFormula.usage}\n${line}` : line;
            continue;
          }
          if (activeFormulaField === 'contraindication' && line) {
            currentFormula.contraindication = currentFormula.contraindication ? `${currentFormula.contraindication}\n${line}` : line;
            continue;
          }
          if (activeFormulaField === 'originalText' && line) {
            currentFormula.originalText = currentFormula.originalText ? `${currentFormula.originalText}\n${line}` : line;
            continue;
          }
          continue;
        }
        if (line.startsWith('患者档案：')) {
          const kv = parseKvPipe(line);
          const name = kv.get('患者档案') || '导入患者';
          const pid = kv.get('患者ID') || `p-docx-${Date.now()}-${parsedPatients.length}`;
          const addr = kv.get('住址');
          const rawDocxAge = kv.get('年龄');
          const parsedDocxAge = rawDocxAge !== undefined && rawDocxAge !== '' ? parseInt(rawDocxAge, 10) : NaN;
          currentPatient = {
            id: pid,
            name,
            gender: kv.get('性别') === '女' ? '女' : '男',
            age: !Number.isNaN(parsedDocxAge) ? parsedDocxAge : 40,
            phone: kv.get('电话') === '无' ? '' : kv.get('电话') || '',
            pinyin: name.toLowerCase(),
            firstVisitDate: kv.get('建档日期') || today,
            tags: (kv.get('标签') || 'DOCX导入')
              .split(/[,，]/)
              .map((t) => t.trim())
              .filter((t) => t && t !== '无'),
            allergies: kv.get('过敏史') || '无',
            ...(addr && addr !== '无' ? { address: addr } : {}),
          };
          parsedPatients.push(currentPatient);
          currentVisit = null;
          activeSection = null;
          continue;
        }

        if (line.startsWith('[就诊记录]')) {
          const cleanLine = line.replace('[就诊记录]', '').trim();
          const kv = parseKvPipe(cleanLine);
          if (!currentPatient) {
            currentPatient = {
              id: `p-docx-${Date.now()}`,
              name: 'DOCX导入患者',
              gender: '男',
              age: 40,
              phone: '',
              pinyin: 'docx',
              firstVisitDate: today,
              tags: ['DOCX导入'],
            };
            parsedPatients.push(currentPatient);
          }
          currentVisit = {
            id: kv.get('医案ID') || `v-docx-${Date.now()}-${parsedVisits.length}`,
            patientId: currentPatient.id,
            patientName: currentPatient.name,
            date: kv.get('日期') || `${today} 12:00`,
            visitType: kv.get('类型') === '复诊' ? '复诊' : '初诊',
            wangZhen: { complexion: '', spirit: '', tongueBody: '', tongueCoat: '' },
            wenZhen: { voice: '', breath: '' },
            wenZhenInquiry: {
              chiefComplaint: '',
              presentIllness: '',
              coldHeat: '',
              sweat: '',
              headBody: '',
              dietDigest: '',
              sleep: '',
              stoolsUrine: '',
            },
            qieZhen: { pulse: '' },
            diagnosis: '',
            syndrome: '',
            pathogenesis: '',
            formulaName: '',
            herbs: [],
            dosesCount: 0,
            usage: '',
            advice: '',
            images: [],
            sectionImages: { exam: [], prescription: [] },
            customContent: '',
          };
          parsedVisits.push(currentVisit);
          activeSection = null;
          continue;
        }

        if (currentVisit) {
          // Handle section headers first (matches 3-section DOCX export format)
          if (/^诊疗记录[：:]/.test(line)) {
            activeSection = 'exam';
            const remainder = line.replace(/^诊疗记录[：:]/, '').trim();
            if (remainder && remainder !== '无') {
              currentVisit.wenZhenInquiry.presentIllness = currentVisit.wenZhenInquiry.presentIllness
                ? `${currentVisit.wenZhenInquiry.presentIllness}\n${remainder}`
                : remainder;
            }
            continue;
          }
          if (/^诊疗图片[（(：:]/.test(line)) {
            activeSection = 'exam_img';
            continue;
          }
          if (/^处方用药与医嘱[：:]/.test(line)) {
            activeSection = 'rx';
            const remainder = line.replace(/^处方用药与医嘱[：:]/, '').trim();
            if (remainder && remainder !== '无') {
              currentVisit.customContent = currentVisit.customContent
                ? `${currentVisit.customContent}\n${remainder}`
                : remainder;
            }
            continue;
          }
          if (/^处方图片[（(：:]/.test(line)) {
            activeSection = 'rx_img';
            continue;
          }

          if (para.images.length > 0) {
            const secImgs = currentVisit.sectionImages || { exam: [], prescription: [] };
            if (activeSection === 'rx' || activeSection === 'rx_img') {
              secImgs.prescription = [...(secImgs.prescription || []), ...para.images];
            } else {
              secImgs.exam = [...(secImgs.exam || []), ...para.images];
            }
            currentVisit.sectionImages = secImgs;
            currentVisit.images = [...(secImgs.exam || []), ...(secImgs.prescription || [])];
            if (!line) continue;
          }

          // Multi-line continuation inside 诊疗记录 or 处方用药与医嘱
          if (activeSection === 'exam' && line && line !== '无') {
            currentVisit.wenZhenInquiry.presentIllness = currentVisit.wenZhenInquiry.presentIllness
              ? `${currentVisit.wenZhenInquiry.presentIllness}\n${line}`
              : line;
            continue;
          }
          if (activeSection === 'rx' && line && line !== '无') {
            currentVisit.customContent = currentVisit.customContent
              ? `${currentVisit.customContent}\n${line}`
              : line;
            continue;
          }

          // Legacy label fallback for older DOCX exports
          const colonIdx = line.indexOf('：');
          if (colonIdx > 0) {
            const label = line.slice(0, colonIdx).trim();
            const val = line.slice(colonIdx + 1).trim();
            const cleanVal = val === '无' ? '' : val;
            if (label === '主诉') currentVisit.wenZhenInquiry.chiefComplaint = cleanVal;
            else if (label === '现病史') currentVisit.wenZhenInquiry.presentIllness = cleanVal;
            else if (label === '望诊') {
              const [mainPart, customPart] = val.split('｜望诊补充：');
              if (customPart) currentVisit.wangZhen.customNote = customPart.trim();
              const mFace = mainPart.match(/面色\s*([^，]+)/);
              const mSpirit = mainPart.match(/神态\s*([^，]+)/);
              const mBody = mainPart.match(/舌质\s*([^，]+)/);
              const mCoat = mainPart.match(/苔\s*(.+)$/);
              if (mFace) currentVisit.wangZhen.complexion = mFace[1] === '无' ? '' : mFace[1].trim();
              if (mSpirit) currentVisit.wangZhen.spirit = mSpirit[1] === '无' ? '' : mSpirit[1].trim();
              if (mBody) currentVisit.wangZhen.tongueBody = mBody[1] === '无' ? '' : mBody[1].trim();
              if (mCoat) currentVisit.wangZhen.tongueCoat = mCoat[1] === '无' ? '' : mCoat[1].trim();
            } else if (label === '闻诊') {
              const [mainPart, customPart] = val.split('｜闻诊补充：');
              if (customPart) currentVisit.wenZhen.customNote = customPart.trim();
              const mVoice = mainPart.match(/语音\s*([^，]+)/);
              const mBreath = mainPart.match(/呼吸\s*(.+)$/);
              if (mVoice) currentVisit.wenZhen.voice = mVoice[1] === '无' ? '' : mVoice[1].trim();
              if (mBreath) currentVisit.wenZhen.breath = mBreath[1] === '无' ? '' : mBreath[1].trim();
            } else if (label === '问诊补充') {
              currentVisit.wenZhenInquiry.customNote = cleanVal;
            } else if (label === '切诊') {
              const [mainPart, customPart] = val.split('｜切诊补充：');
              if (customPart) currentVisit.qieZhen.customNote = customPart.trim();
              const mPulse = mainPart.match(/脉象\s*([^，]+)/);
              const mAbd = mainPart.match(/腹诊\s*(.+)$/);
              if (mPulse) currentVisit.qieZhen.pulse = mPulse[1] === '无' ? '' : mPulse[1].trim();
              if (mAbd) currentVisit.qieZhen.abdomen = mAbd[1] === '无' ? '' : mAbd[1].trim();
            } else if (label === '中医诊断') {
              const m = cleanVal.match(/^(.+?)（(.+)）$/);
              if (m) {
                currentVisit.diagnosis = m[1].trim();
                currentVisit.syndrome = m[2].trim();
              } else {
                currentVisit.diagnosis = cleanVal;
              }
            } else if (label === '病机分析') {
              currentVisit.pathogenesis = cleanVal;
            } else if (label === '处方名称') {
              const m = cleanVal.match(/^(.+?)（(\d+)剂）$/);
              if (m) {
                currentVisit.formulaName = m[1].trim();
                currentVisit.dosesCount = parseInt(m[2], 10) || 0;
              } else {
                currentVisit.formulaName = cleanVal;
              }
            } else if (label === '药味组成' && cleanVal) {
              currentVisit.herbs = cleanVal
                .split(/[;；]/)
                .map((s) => s.trim())
                .filter(Boolean)
                .map((item) => {
                  const mNote = item.match(/^(.+?)\(([^)]+)\)$/);
                  const core = mNote ? mNote[1].trim() : item;
                  const note = mNote ? mNote[2].trim() : undefined;
                  const mHerb = core.match(/^([^\s]+)\s+(.*)$/);
                  return {
                    name: mHerb?.[1] || core,
                    dosage: mHerb?.[2] || '10g',
                    ...(note ? { note } : {}),
                  };
                });
            } else if (label === '煎服法') {
              currentVisit.usage = cleanVal;
            } else if (label === '医嘱' || label === '患者备注') {
              currentVisit.advice = cleanVal;
            } else if (label === '医生自由补充随记') {
              currentVisit.customContent = cleanVal;
            }
          }
        }
      }

      if (parsedPatients.length > 0 || parsedFormulas.length > 0) {
        const normalizedVisits = parsedVisits.map((v) => {
          const splitRx = splitPrescriptionAndAdvice(v.customContent || '', v.advice);
          return normalizeVisitRecord({
            ...v,
            customContent: splitRx.prescription,
            advice: splitRx.advice,
          });
        });
        return {
          mode: 'structured',
          patients: parsedPatients,
          visits: normalizedVisits,
          customFormulas: parsedFormulas,
          imageCount: countImages(normalizedVisits, parsedFormulas),
          sourceFormat: 'DOCX',
        };
      }
    }

    // Fallback for external .docx files: extract all text + all media images
    const extractedText = paragraphsData.map((p) => p.text).filter(Boolean).join('\n');
    const allMediaImages = Array.from(mediaUrlByPath.values());

    return buildSingleNoteResult(
      file.name.replace(/\.[^.]+$/, ''),
      extractedText || '从 DOCX 文档导入的医案',
      allMediaImages,
      'DOCX'
    );
  }

  // Fallback: read as text
  const text = await file.text();
  return parseTextImport(text, file.name);
};
