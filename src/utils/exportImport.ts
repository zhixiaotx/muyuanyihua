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
import { Patient, VisitRecord } from '../types';

export interface ParsedImportResult {
  mode: 'structured' | 'single_note';
  patients: Patient[];
  visits: VisitRecord[];
  imageCount: number;
  sourceFormat: string;
}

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
}

const formatByteSize = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

const isTextExportFilename = (filename: string): boolean =>
  /\.(json|txt|md|csv|html|htm)$/i.test(filename);

export const triggerDownload = (blob: Blob, filename: string): ExportedFilePayload => {
  const mimeType = blob.type || 'application/octet-stream';
  const payload: ExportedFilePayload = {
    blob,
    filename,
    mimeType,
    sizeLabel: formatByteSize(blob.size),
    isText: isTextExportFilename(filename),
  };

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

export const redownloadExportedFile = (payload: ExportedFilePayload): void => {
  triggerDownload(payload.blob, payload.filename);
};

export const shareExportedFile = async (
  payload: ExportedFilePayload
): Promise<'shared' | 'aborted' | 'unsupported'> => {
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

// 1. JSON Export
export const exportToJson = (
  patients: Patient[],
  visits: VisitRecord[],
  filePrefix?: string
): ExportedFilePayload => {
  const data = {
    app: '沐源医话',
    version: '2.0',
    exportDate: new Date().toISOString(),
    patients,
    visits,
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
  return triggerDownload(blob, `${getExportPrefix(filePrefix)}_完整备份_${getDateTimeStamp()}.json`);
};

// 2. TXT Export (includes embedded Base64 image data lines)
export const exportToTxt = (
  patients: Patient[],
  visits: VisitRecord[],
  filePrefix?: string
): ExportedFilePayload => {
  let txt = `【沐源医话 - 中医电子医案完整导出（含诊疗图片）】\n`;
  txt += `导出时间: ${new Date().toLocaleString()}\n`;
  txt += `患者总数: ${patients.length} 位 | 医案总数: ${visits.length} 诊\n\n`;

  patients.forEach((p) => {
    txt += `==================================================\n`;
    txt += `患者姓名: ${p.name} | 性别: ${p.gender} | 年龄: ${p.age} | 电话: ${p.phone || '无'}\n`;
    txt += `标签: ${p.tags.join(', ')} | 过敏史: ${p.allergies || '无'} | 建档日期: ${p.firstVisitDate}\n`;
    const pVisits = visits.filter((v) => v.patientId === p.id);
    txt += `就诊记录 (${pVisits.length}次):\n`;
    pVisits.forEach((v, idx) => {
      txt += `  [${idx + 1}] ${v.date} (${v.visitType}) [医案ID:${v.id}]\n`;
      txt += `      主诉: ${v.wenZhenInquiry.chiefComplaint || '无'}\n`;
      txt += `      现病史: ${v.wenZhenInquiry.presentIllness || '无'}\n`;
      txt += `      望诊: 面色 ${v.wangZhen.complexion || '无'}, 神态 ${v.wangZhen.spirit || '无'}, 舌质 ${v.wangZhen.tongueBody || '无'}, 苔 ${v.wangZhen.tongueCoat || '无'}${v.wangZhen.customNote ? ` | 望诊补充: ${v.wangZhen.customNote}` : ''}\n`;
      txt += `      闻诊: 语音 ${v.wenZhen.voice || '无'}, 呼吸 ${v.wenZhen.breath || '无'}${v.wenZhen.customNote ? ` | 闻诊补充: ${v.wenZhen.customNote}` : ''}\n`;
      txt += `      问诊补充: ${v.wenZhenInquiry.customNote || '无'}\n`;
      txt += `      切诊: 脉象 ${v.qieZhen.pulse || '无'}, 腹诊 ${v.qieZhen.abdomen || '无'}${v.qieZhen.customNote ? ` | 切诊补充: ${v.qieZhen.customNote}` : ''}\n`;
      txt += `      诊断: ${v.diagnosis} (${v.syndrome})\n`;
      txt += `      方剂: ${v.formulaName} (${v.dosesCount}剂)\n`;
      txt += `      药味: ${v.herbs.map((h) => `${h.name}${h.dosage}${h.note ? `(${h.note})` : ''}`).join(', ')}\n`;
      txt += `      煎服法: ${v.usage} | 医嘱: ${v.advice}\n`;
      if (v.customContent) {
        txt += `      医生自定义随记: ${v.customContent}\n`;
      }
      if (v.images && v.images.length > 0) {
        txt += `      诊疗图片 (${v.images.length}张):\n`;
        v.images.forEach((img, imgIdx) => {
          txt += `      [IMAGE_${imgIdx + 1}]: ${img}\n`;
        });
      }
    });
    txt += `\n`;
  });

  // Append structured payload marker at the end for lossless round-trip import
  txt += `\n<!--MUYUAN_JSON_START-->\n${JSON.stringify({ patients, visits })}\n<!--MUYUAN_JSON_END-->\n`;

  const blob = new Blob([txt], { type: 'text/plain;charset=utf-8' });
  return triggerDownload(blob, `${getExportPrefix(filePrefix)}_医案文本含图_${getDateTimeStamp()}.txt`);
};

// 3. Markdown Export (.md, embeds Markdown base64 images)
export const exportToMd = (
  patients: Patient[],
  visits: VisitRecord[],
  filePrefix?: string
): ExportedFilePayload => {
  let md = `# 沐源医话 - 中医电子医案档案\n\n`;
  md += `> 导出时间: ${new Date().toLocaleString()} | 患者总数: ${patients.length} | 医案总数: ${visits.length}\n\n`;

  patients.forEach((p) => {
    md += `## 患者: ${p.name} (${p.gender}, ${p.age}岁)\n\n`;
    md += `- **电话**: ${p.phone || '无'}\n`;
    md += `- **临床标签**: ${p.tags.join(', ')}\n`;
    md += `- **过敏史**: ${p.allergies || '无'}\n`;
    md += `- **建档日期**: ${p.firstVisitDate}\n\n`;
    const pVisits = visits.filter((v) => v.patientId === p.id);
    md += `### 诊疗时间轴\n\n`;
    pVisits.forEach((v) => {
      md += `#### ${v.date} [${v.visitType}]\n\n`;
      md += `- **主诉**: ${v.wenZhenInquiry.chiefComplaint || '无'}\n`;
      md += `- **现病史**: ${v.wenZhenInquiry.presentIllness || '无'}\n`;
      md += `- **四诊摘要**: 面色 ${v.wangZhen.complexion || '无'} | 舌质 ${v.wangZhen.tongueBody || '无'}, 苔 ${v.wangZhen.tongueCoat || '无'} | 脉象 ${v.qieZhen.pulse || '无'}\n`;
      if (v.wangZhen.customNote) md += `- **望诊补充**: ${v.wangZhen.customNote}\n`;
      if (v.wenZhen.customNote) md += `- **闻诊补充**: ${v.wenZhen.customNote}\n`;
      if (v.wenZhenInquiry.customNote) md += `- **问诊补充**: ${v.wenZhenInquiry.customNote}\n`;
      if (v.qieZhen.customNote) md += `- **切诊补充**: ${v.qieZhen.customNote}\n`;
      md += `- **中医诊断**: **${v.diagnosis}** (${v.syndrome})\n`;
      md += `- **处方**: ${v.formulaName} (${v.dosesCount}剂)\n`;
      md += `  - **药味**: ${v.herbs.map((h) => `\`${h.name} ${h.dosage}${h.note ? `(${h.note})` : ''}\``).join(', ')}\n`;
      md += `- **煎服法**: ${v.usage}\n`;
      md += `- **医嘱**: ${v.advice}\n`;
      if (v.customContent) md += `- **自定义随记**: ${v.customContent}\n`;
      if (v.images && v.images.length > 0) {
        md += `\n**诊疗图片（舌苔/检查单）**:\n\n`;
        v.images.forEach((img, i) => {
          md += `![诊疗图片_${i + 1}](${img})\n\n`;
        });
      }
      md += `\n`;
    });
    md += `---\n\n`;
  });

  md += `\n<!--MUYUAN_JSON_START\n${JSON.stringify({ patients, visits })}\nMUYUAN_JSON_END-->\n`;

  const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
  return triggerDownload(blob, `${getExportPrefix(filePrefix)}_医案笔记含图_${getDateTimeStamp()}.md`);
};

// Build shared HTML body for HTML & Word DOC export
const buildRichHtmlBody = (patients: Patient[], visits: VisitRecord[], isWordDoc: boolean) => {
  let body = '';
  body += `<h1>沐源医话 - 中医电子医案病历档案</h1>`;
  body += `<p class="summary">导出时间：${escapeHtml(new Date().toLocaleString())} ｜ 患者档案数：${patients.length} 位 ｜ 医案总数：${visits.length} 诊</p>`;

  patients.forEach((p) => {
    body += `<h2>患者：${escapeHtml(p.name)}（${escapeHtml(p.gender)}，${p.age}岁） ｜ 电话：${escapeHtml(p.phone || '无')} ｜ 过敏史：${escapeHtml(p.allergies || '无')}</h2>`;
    const pVisits = visits.filter((v) => v.patientId === p.id);
    if (pVisits.length === 0) {
      body += `<p style="color:#6b7280;font-size:13px;">暂无看诊记录（建档日期：${escapeHtml(p.firstVisitDate)}）</p>`;
    }
    pVisits.forEach((v) => {
      body += `<div class="card">`;
      body += `<div class="meta"><strong>${escapeHtml(v.date)}</strong> [${escapeHtml(v.visitType)}]</div>`;
      body += `<p><strong>主诉：</strong>${escapeHtml(v.wenZhenInquiry.chiefComplaint || '无')}</p>`;
      body += `<p><strong>现病史：</strong>${escapeHtml(v.wenZhenInquiry.presentIllness || '无')}</p>`;
      body += `<p><strong>望诊：</strong>面色 ${escapeHtml(v.wangZhen.complexion || '无')}，神态 ${escapeHtml(v.wangZhen.spirit || '无')}，舌质 ${escapeHtml(v.wangZhen.tongueBody || '无')}，苔 ${escapeHtml(v.wangZhen.tongueCoat || '无')}${v.wangZhen.customNote ? `（补充：${escapeHtml(v.wangZhen.customNote)}）` : ''}</p>`;
      body += `<p><strong>闻诊：</strong>语音 ${escapeHtml(v.wenZhen.voice || '无')}，呼吸 ${escapeHtml(v.wenZhen.breath || '无')}${v.wenZhen.customNote ? `（补充：${escapeHtml(v.wenZhen.customNote)}）` : ''}</p>`;
      if (v.wenZhenInquiry.customNote) {
        body += `<p><strong>问诊补充：</strong>${escapeHtml(v.wenZhenInquiry.customNote)}</p>`;
      }
      body += `<p><strong>切诊：</strong>脉象 ${escapeHtml(v.qieZhen.pulse || '无')}，腹诊 ${escapeHtml(v.qieZhen.abdomen || '无')}${v.qieZhen.customNote ? `（补充：${escapeHtml(v.qieZhen.customNote)}）` : ''}</p>`;
      body += `<p><strong>中医诊断：</strong>${escapeHtml(v.diagnosis)}（${escapeHtml(v.syndrome)}）</p>`;
      body += `<p><strong>处方：</strong>${escapeHtml(v.formulaName)}（${v.dosesCount}剂）</p>`;
      body += `<div style="margin:6px 0;"><strong>药味组成：</strong>`;
      v.herbs.forEach((h) => {
        body += `<span class="herb">${escapeHtml(h.name)} <strong>${escapeHtml(h.dosage)}</strong>${h.note ? `(${escapeHtml(h.note)})` : ''}</span> `;
      });
      body += `</div>`;
      if (v.customContent) {
        body += `<p><strong>医生自由补充随记：</strong>${escapeHtml(v.customContent)}</p>`;
      }
      body += `<p style="margin-top:8px;font-size:13px;color:#4b5563;"><strong>煎服法：</strong>${escapeHtml(v.usage)} ｜ <strong>医嘱：</strong>${escapeHtml(v.advice)}</p>`;

      if (v.images && v.images.length > 0) {
        body += `<div style="margin-top:12px;"><strong>诊疗本地图片（舌苔照片 / 医院检查单，共 ${v.images.length} 张）：</strong><br/>`;
        v.images.forEach((img, i) => {
          const widthAttr = isWordDoc ? 'width="260"' : '';
          body += `<img ${widthAttr} src="${img}" alt="诊疗图片${i + 1}" style="max-width:280px;max-height:280px;border-radius:8px;border:1px solid #d1d5db;margin:6px 8px 6px 0;object-fit:contain;" />`;
        });
        body += `</div>`;
      }
      body += `</div>`;
    });
  });

  // Embed lossless JSON payload inside hidden script/div so re-importing .html or .doc recovers everything + images
  const safeJson = JSON.stringify({ patients, visits }).replace(/</g, '\\u003c');
  body += `<script id="muyuan-ehr-payload" type="application/json">${safeJson}</script>`;
  return body;
};

// 4. HTML Export
export const buildPrintableHtmlPayload = (
  patients: Patient[],
  visits: VisitRecord[],
  filePrefix?: string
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
${buildRichHtmlBody(patients, visits, false)}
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
  filePrefix?: string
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
${buildRichHtmlBody(patients, visits, false)}
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  return triggerDownload(blob, `${getExportPrefix(filePrefix)}_网页病历含图_${getDateTimeStamp()}.html`);
};

// 5. DOC Export (Microsoft Word / WPS compatible .doc with embedded images)
export const exportToDoc = (
  patients: Patient[],
  visits: VisitRecord[],
  filePrefix?: string
): ExportedFilePayload => {
  const docHtml = `<html xmlns:o="urn:schemas-microsoft-com:office:office"
xmlns:w="urn:schemas-microsoft-com:office:word"
xmlns="http://www.w3.org/TR/REC-html40">
<head>
  <meta charset="utf-8" />
  <title>沐源医话电子医案文档</title>
  <!--[if gte mso 9]>
  <xml>
    <w:WordDocument>
      <w:View>Print</w:View>
      <w:Zoom>100</w:Zoom>
      <w:DoNotOptimizeForBrowser/>
    </w:WordDocument>
  </xml>
  <![endif]-->
  <style>
    body{font-family:"SimSun","Microsoft YaHei",sans-serif;color:#1e293b;line-height:1.6;}
    h1{color:#065f46;border-bottom:2pt solid #065f46;padding-bottom:6pt;font-size:18pt;}
    .summary{color:#475569;font-size:10.5pt;margin-bottom:14pt;}
    h2{color:#047857;margin-top:16pt;font-size:13pt;background:#ecfdf5;padding:4pt 8pt;}
    .card{border:1pt solid #cbd5e1;padding:10pt;margin-bottom:12pt;background:#ffffff;}
    .meta{color:#065f46;font-size:10.5pt;margin-bottom:6pt;border-bottom:1pt solid #e2e8f0;padding-bottom:4pt;}
    .herb{display:inline-block;background:#f0fdf4;border:1pt solid #86efac;padding:2pt 6pt;margin:2pt;font-size:10pt;}
  </style>
</head>
<body>
${buildRichHtmlBody(patients, visits, true)}
</body>
</html>`;

  const blob = new Blob(['\ufeff', docHtml], { type: 'application/msword;charset=utf-8' });
  return triggerDownload(blob, `${getExportPrefix(filePrefix)}_Word医案文档含图_${getDateTimeStamp()}.doc`);
};

// Helper: decode Base64 data URI to Uint8Array and normalize format + dimensions for DOCX ImageRun
const base64ToUint8Array = (base64: string): Uint8Array => {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
};

const prepareDocxImage = async (
  dataUrl: string
): Promise<{ type: 'png' | 'jpg' | 'gif' | 'bmp'; data: Uint8Array; width: number; height: number } | null> => {
  if (!dataUrl.startsWith('data:image/')) return null;

  const dimensions = await new Promise<{ width: number; height: number; img: HTMLImageElement | null }>((resolve) => {
    let settled = false;
    const finish = (res: { width: number; height: number; img: HTMLImageElement | null }) => {
      if (settled) return;
      settled = true;
      resolve(res);
    };
    const timer = window.setTimeout(() => finish({ width: 320, height: 240, img: null }), 2500);
    const img = new Image();
    img.onload = () => {
      window.clearTimeout(timer);
      const natW = img.naturalWidth || 400;
      const natH = img.naturalHeight || 300;
      const maxW = 420;
      const maxH = 380;
      const ratio = Math.min(maxW / natW, maxH / natH, 1);
      finish({
        width: Math.max(60, Math.round(natW * ratio)),
        height: Math.max(60, Math.round(natH * ratio)),
        img,
      });
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      finish({ width: 320, height: 240, img: null });
    };
    img.src = dataUrl;
  });

  const mimeMatch = dataUrl.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/);
  if (mimeMatch) {
    const subType = mimeMatch[1].toLowerCase();
    const rawB64 = mimeMatch[2];
    if (subType === 'png' || subType === 'jpeg' || subType === 'jpg' || subType === 'gif' || subType === 'bmp') {
      return {
        type: subType === 'jpeg' ? 'jpg' : subType,
        data: base64ToUint8Array(rawB64),
        width: dimensions.width,
        height: dimensions.height,
      };
    }
  }

  // Convert WebP or other formats via offscreen canvas to PNG for universal Word compatibility
  if (dimensions.img) {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = dimensions.img.naturalWidth || dimensions.width;
      canvas.height = dimensions.img.naturalHeight || dimensions.height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(dimensions.img, 0, 0);
        const pngDataUrl = canvas.toDataURL('image/png');
        const pngB64 = pngDataUrl.split(',')[1] || '';
        return {
          type: 'png',
          data: base64ToUint8Array(pngB64),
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

// 5b. Native DOCX Export (.docx OOXML with embedded binary images)
export const exportToDocx = async (
  patients: Patient[],
  visits: VisitRecord[],
  filePrefix?: string
): Promise<ExportedFilePayload> => {
  const children: Paragraph[] = [];
  const totalImages = visits.reduce((sum, v) => sum + (v.images?.length || 0), 0);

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
          text: `导出时间：${new Date().toLocaleString()} ｜ 患者档案数：${patients.length} 位 ｜ 医案总数：${visits.length} 诊 ｜ 随附诊疗图片：${totalImages} 张`,
          size: 20,
          color: '475569',
        }),
      ],
    })
  );

  const addLabeledLine = (label: string, value: string) => {
    children.push(
      new Paragraph({
        spacing: { after: 80 },
        children: [
          new TextRun({ text: `${label}：`, bold: true, size: 21, color: '1E293B' }),
          new TextRun({ text: value || '无', size: 21, color: '334155' }),
        ],
      })
    );
  };

  for (const p of patients) {
    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 240, after: 100 },
        shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'ECFDF5' },
        children: [
          new TextRun({
            text: `患者档案：${p.name}｜性别：${p.gender}｜年龄：${p.age}｜电话：${p.phone || '无'}｜过敏史：${p.allergies || '无'}｜标签：${p.tags.join(',') || '无'}｜建档日期：${p.firstVisitDate}｜患者ID：${p.id}`,
            bold: true,
            size: 23,
            color: '047857',
          }),
        ],
      })
    );

    const pVisits = visits.filter((v) => v.patientId === p.id);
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

      addLabeledLine('主诉', v.wenZhenInquiry.chiefComplaint);
      addLabeledLine('现病史', v.wenZhenInquiry.presentIllness);
      addLabeledLine(
        '望诊',
        `面色 ${v.wangZhen.complexion || '无'}，神态 ${v.wangZhen.spirit || '无'}，舌质 ${v.wangZhen.tongueBody || '无'}，苔 ${v.wangZhen.tongueCoat || '无'}${v.wangZhen.customNote ? `｜望诊补充：${v.wangZhen.customNote}` : ''}`
      );
      addLabeledLine(
        '闻诊',
        `语音 ${v.wenZhen.voice || '无'}，呼吸 ${v.wenZhen.breath || '无'}${v.wenZhen.customNote ? `｜闻诊补充：${v.wenZhen.customNote}` : ''}`
      );
      if (v.wenZhenInquiry.customNote) {
        addLabeledLine('问诊补充', v.wenZhenInquiry.customNote);
      }
      addLabeledLine(
        '切诊',
        `脉象 ${v.qieZhen.pulse || '无'}，腹诊 ${v.qieZhen.abdomen || '无'}${v.qieZhen.customNote ? `｜切诊补充：${v.qieZhen.customNote}` : ''}`
      );
      addLabeledLine('中医诊断', `${v.diagnosis}${v.syndrome ? `（${v.syndrome}）` : ''}`);
      if (v.pathogenesis) {
        addLabeledLine('病机分析', v.pathogenesis);
      }
      addLabeledLine('处方名称', `${v.formulaName}（${v.dosesCount}剂）`);
      addLabeledLine(
        '药味组成',
        v.herbs.map((h) => `${h.name} ${h.dosage}${h.note ? `(${h.note})` : ''}`).join('；')
      );
      addLabeledLine('煎服法', v.usage);
      addLabeledLine('医嘱', v.advice);
      if (v.customContent) {
        addLabeledLine('医生自由补充随记', v.customContent);
      }

      if (v.images && v.images.length > 0) {
        children.push(
          new Paragraph({
            spacing: { before: 100, after: 80 },
            children: [
              new TextRun({
                text: `诊疗本地图片（舌苔照片 / 医院检查单，共 ${v.images.length} 张）：`,
                bold: true,
                size: 21,
                color: '047857',
              }),
            ],
          })
        );

        for (let idx = 0; idx < v.images.length; idx++) {
          const prepared = await prepareDocxImage(v.images[idx]);
          if (prepared) {
            children.push(
              new Paragraph({
                spacing: { after: 120 },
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
    description: '由沐源医话中医电子医案系统导出（含文字记录与本地诊疗图片）',
    sections: [{ children }],
  });

  const blob = await Packer.toBlob(doc);
  return triggerDownload(blob, `${getExportPrefix(filePrefix)}_Word医案文档含图_${getDateTimeStamp()}.docx`);
};

// 6. CSV Export (with embedded image data column)
const escapeCsvCell = (val: string | number | undefined) => {
  const str = String(val ?? '');
  return `"${str.replace(/"/g, '""')}"`;
};

export const exportToCsv = (
  patients: Patient[],
  visits: VisitRecord[],
  filePrefix?: string
): ExportedFilePayload => {
  const headers = [
    '患者ID', '患者姓名', '性别', '年龄', '电话', '标签',
    '医案ID', '就诊日期', '就诊类型', '主诉', '现病史',
    '望诊', '闻诊', '切诊脉象', '中医诊断', '证候', '病机',
    '方剂名称', '剂数', '药味明细', '煎服法', '医嘱', '自定义随记',
    '图片数量', '图片Base64数据(|||分隔)'
  ];
  let csv = '\uFEFF' + headers.map(escapeCsvCell).join(',') + '\n';

  visits.forEach((v) => {
    const p = patients.find((pt) => pt.id === v.patientId);
    const herbsStr = v.herbs.map((h) => `${h.name}${h.dosage}${h.note ? `(${h.note})` : ''}`).join('; ');
    const wangStr = `面色:${v.wangZhen.complexion};神态:${v.wangZhen.spirit};舌质:${v.wangZhen.tongueBody};舌苔:${v.wangZhen.tongueCoat}${v.wangZhen.customNote ? `;补充:${v.wangZhen.customNote}` : ''}`;
    const wenStr = `语音:${v.wenZhen.voice};呼吸:${v.wenZhen.breath}${v.wenZhen.customNote ? `;补充:${v.wenZhen.customNote}` : ''}`;
    const imgs = v.images || [];
    const row = [
      p?.id || v.patientId,
      p?.name || v.patientName,
      p?.gender || '男',
      p?.age || 40,
      p?.phone || '',
      p?.tags.join('|') || '',
      v.id,
      v.date,
      v.visitType,
      v.wenZhenInquiry.chiefComplaint,
      v.wenZhenInquiry.presentIllness,
      wangStr,
      wenStr,
      v.qieZhen.pulse,
      v.diagnosis,
      v.syndrome,
      v.pathogenesis,
      v.formulaName,
      v.dosesCount,
      herbsStr,
      v.usage,
      v.advice,
      v.customContent || '',
      imgs.length,
      imgs.join('|||')
    ];
    csv += row.map(escapeCsvCell).join(',') + '\n';
  });

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  return triggerDownload(blob, `${getExportPrefix(filePrefix)}_医案表格含图_${getDateTimeStamp()}.csv`);
};

// 7. XLSX Export (Multi-sheet Excel workbook with chunked Base64 images to avoid Excel 32,767-char cell limit!)
export const exportToXlsx = (
  patients: Patient[],
  visits: VisitRecord[],
  filePrefix?: string
): ExportedFilePayload => {
  const wb = XLSX.utils.book_new();

  // Sheet 1: 医案明细
  const visitRows = visits.map((v) => {
    const p = patients.find((pt) => pt.id === v.patientId);
    return {
      '医案ID': v.id,
      '患者ID': v.patientId,
      '患者姓名': p?.name || v.patientName,
      '性别': p?.gender || '',
      '年龄': p?.age || '',
      '电话': p?.phone || '',
      '就诊日期': v.date,
      '就诊类型': v.visitType,
      '主诉': v.wenZhenInquiry.chiefComplaint,
      '现病史': v.wenZhenInquiry.presentIllness,
      '望诊_面色': v.wangZhen.complexion,
      '望诊_神态': v.wangZhen.spirit,
      '望诊_舌质': v.wangZhen.tongueBody,
      '望诊_舌苔': v.wangZhen.tongueCoat,
      '望诊_自定义补充': v.wangZhen.customNote || '',
      '闻诊_语音': v.wenZhen.voice,
      '闻诊_呼吸': v.wenZhen.breath,
      '闻诊_自定义补充': v.wenZhen.customNote || '',
      '问诊_寒热': v.wenZhenInquiry.coldHeat,
      '问诊_汗出': v.wenZhenInquiry.sweat,
      '问诊_饮食': v.wenZhenInquiry.dietDigest,
      '问诊_睡眠': v.wenZhenInquiry.sleep,
      '问诊_自定义补充': v.wenZhenInquiry.customNote || '',
      '切诊_脉象': v.qieZhen.pulse,
      '切诊_腹诊': v.qieZhen.abdomen || '',
      '切诊_自定义补充': v.qieZhen.customNote || '',
      '中医诊断': v.diagnosis,
      '中医证候': v.syndrome,
      '病机分析': v.pathogenesis,
      '方剂名称': v.formulaName,
      '剂数': v.dosesCount,
      '药味组成': v.herbs.map((h) => `${h.name}:${h.dosage}${h.note ? `(${h.note})` : ''}`).join(' | '),
      '煎服法': v.usage,
      '医嘱': v.advice,
      '医生自由随记': v.customContent || '',
      '附带图片数量': (v.images || []).length,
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
    '临床标签': p.tags.join(','),
    '过敏史': p.allergies || '',
    '家庭住址': p.address || '',
  }));
  const wsPatients = XLSX.utils.json_to_sheet(patientRows);
  XLSX.utils.book_append_sheet(wb, wsPatients, '患者档案');

  // Sheet 3: 诊疗图片数据 (Chunk Base64 into 30,000 char segments so Excel never truncates!)
  const imageRows: Record<string, string | number>[] = [];
  const CHUNK_SIZE = 30000;
  visits.forEach((v) => {
    (v.images || []).forEach((img, idx) => {
      const row: Record<string, string | number> = {
        '医案ID': v.id,
        '患者姓名': v.patientName,
        '就诊日期': v.date,
        '图片序号': idx + 1,
      };
      const totalChunks = Math.ceil(img.length / CHUNK_SIZE);
      row['分片总数'] = totalChunks;
      for (let c = 0; c < totalChunks; c++) {
        row[`数据分片_${c + 1}`] = img.slice(c * CHUNK_SIZE, (c + 1) * CHUNK_SIZE);
      }
      imageRows.push(row);
    });
  });
  if (imageRows.length === 0) {
    imageRows.push({ '医案ID': '', '患者姓名': '', '就诊日期': '', '图片序号': 0, '分片总数': 0, '数据分片_1': '' });
  }
  const wsImages = XLSX.utils.json_to_sheet(imageRows);
  XLSX.utils.book_append_sheet(wb, wsImages, '诊疗图片数据');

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

// Parse CSV text supporting quoted fields & newlines
const parseCsvRows = (csvText: string): string[][] => {
  const text = csvText.replace(/^\uFEFF/, '');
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
      } else if (ch === ',') {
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

const countImages = (visits: VisitRecord[]) =>
  visits.reduce((acc, v) => acc + (v.images?.length || 0), 0);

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

  const visit: VisitRecord = {
    id: 'v-' + Date.now(),
    patientId: pid,
    patientName: patient.name,
    date: `${today} ${new Date().toTimeString().slice(0, 5)}`,
    visitType: '初诊',
    wangZhen: { complexion: '详见导入内容', spirit: '', tongueBody: '', tongueCoat: '' },
    wenZhen: { voice: '', breath: '' },
    wenZhenInquiry: {
      chiefComplaint: content.slice(0, 120) + (content.length > 120 ? '...' : ''),
      presentIllness: content,
      coldHeat: '', sweat: '', headBody: '', dietDigest: '', sleep: '', stoolsUrine: '',
    },
    qieZhen: { pulse: '' },
    diagnosis: `导入医案 (${sourceFormat})`,
    syndrome: '待辨证',
    pathogenesis: '',
    formulaName: '详见原文档',
    herbs: [],
    dosesCount: 7,
    usage: '水煎服',
    advice: '已完整导入原文档文字与附图。',
    images,
    customContent: content,
  };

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
  const text = rawText.trim();

  // 1. Check JSON directly
  if (text.startsWith('{') || text.startsWith('[')) {
    try {
      const parsed = JSON.parse(text);
      if (Array.isArray(parsed.patients) && Array.isArray(parsed.visits)) {
        return {
          mode: 'structured',
          patients: parsed.patients,
          visits: parsed.visits,
          imageCount: countImages(parsed.visits),
          sourceFormat: 'JSON',
        };
      }
    } catch {
      // fall through
    }
  }

  // 2. Check embedded lossless payload in TXT / MD / HTML / DOC
  const commentPayloadMatch = text.match(/<!--MUYUAN_JSON_START\s*([\s\S]*?)\s*MUYUAN_JSON_END-->/);
  if (commentPayloadMatch?.[1]) {
    try {
      const parsed = JSON.parse(commentPayloadMatch[1]);
      if (Array.isArray(parsed.patients) && Array.isArray(parsed.visits)) {
        return {
          mode: 'structured',
          patients: parsed.patients,
          visits: parsed.visits,
          imageCount: countImages(parsed.visits),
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
        return {
          mode: 'structured',
          patients: parsed.patients,
          visits: parsed.visits,
          imageCount: countImages(parsed.visits),
          sourceFormat: ext === 'doc' ? 'DOC' : 'HTML',
        };
      }
    } catch {
      // fall through
    }
  }

  // 3. Check CSV format
  if (ext === 'csv' || (text.includes('患者姓名') && text.includes('就诊日期') && text.includes(','))) {
    const rows = parseCsvRows(text);
    if (rows.length >= 2) {
      const header = rows[0];
      const colIdx = (name: string) => header.findIndex((h) => h.includes(name));
      const idxName = colIdx('姓名');
      const idxGender = colIdx('性别');
      const idxAge = colIdx('年龄');
      const idxPhone = colIdx('电话');
      const idxDate = colIdx('就诊日期');
      const idxType = colIdx('就诊类型');
      const idxChief = colIdx('主诉');
      const idxDiag = colIdx('诊断');
      const idxSyn = colIdx('证候');
      const idxFormula = colIdx('方剂');
      const idxDoses = colIdx('剂数');
      const idxHerbs = colIdx('药味');
      const idxImgs = colIdx('图片Base64');

      if (idxName !== -1) {
        const patientMap = new Map<string, Patient>();
        const parsedVisits: VisitRecord[] = [];
        const today = getDateStamp();

        for (let r = 1; r < rows.length; r++) {
          const cols = rows[r];
          const pName = (cols[idxName] || '').trim() || `CSV患者_${r}`;
          let patient = patientMap.get(pName);
          if (!patient) {
            patient = {
              id: `p-csv-${Date.now()}-${r}`,
              name: pName,
              gender: cols[idxGender] === '女' ? '女' : '男',
              age: parseInt(cols[idxAge] || '40', 10) || 40,
              phone: cols[idxPhone] || '',
              pinyin: pName.toLowerCase(),
              firstVisitDate: today,
              tags: ['CSV导入'],
            };
            patientMap.set(pName, patient);
          }

          const rawImgCell = idxImgs !== -1 ? (cols[idxImgs] || '') : cols.join(' ');
          const { images } = extractBase64Images(rawImgCell);

          const herbsRaw = idxHerbs !== -1 ? (cols[idxHerbs] || '') : '';
          const herbs = herbsRaw
            .split(/[;；]/)
            .map((s) => s.trim())
            .filter(Boolean)
            .map((item) => {
              const m = item.match(/^([^\d\s]+)\s*(.*)$/);
              return { name: m?.[1] || item, dosage: m?.[2] || '10g' };
            });

          parsedVisits.push({
            id: `v-csv-${Date.now()}-${r}`,
            patientId: patient.id,
            patientName: patient.name,
            date: (idxDate !== -1 && cols[idxDate]) ? cols[idxDate] : `${today} 12:00`,
            visitType: (idxType !== -1 && cols[idxType] === '复诊') ? '复诊' : '初诊',
            wangZhen: { complexion: '', spirit: '', tongueBody: '', tongueCoat: '' },
            wenZhen: { voice: '', breath: '' },
            wenZhenInquiry: {
              chiefComplaint: idxChief !== -1 ? (cols[idxChief] || '') : '',
              presentIllness: '',
              coldHeat: '', sweat: '', headBody: '', dietDigest: '', sleep: '', stoolsUrine: '',
            },
            qieZhen: { pulse: '' },
            diagnosis: idxDiag !== -1 ? (cols[idxDiag] || '未填') : '未填',
            syndrome: idxSyn !== -1 ? (cols[idxSyn] || '') : '',
            pathogenesis: '',
            formulaName: idxFormula !== -1 ? (cols[idxFormula] || '自拟方') : '自拟方',
            herbs,
            dosesCount: idxDoses !== -1 ? (parseInt(cols[idxDoses] || '7', 10) || 7) : 7,
            usage: '水煎服',
            advice: '',
            images,
          });
        }

        const parsedPatients = Array.from(patientMap.values());
        return {
          mode: 'structured',
          patients: parsedPatients,
          visits: parsedVisits,
          imageCount: countImages(parsedVisits),
          sourceFormat: 'CSV',
        };
      }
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
      plainText || fallbackExtract.cleanText,
      allImgs,
      ext === 'doc' ? 'DOC' : 'HTML'
    );
  }

  // 5. Fallback for external TXT / MD
  const { cleanText, images } = extractBase64Images(text);
  return buildSingleNoteResult(
    fileName ? fileName.replace(/\.[^.]+$/, '') : '',
    cleanText,
    images,
    ext ? ext.toUpperCase() : 'TXT/MD'
  );
};

// Parse binary files (.xlsx, .xls, .docx) including embedded images
export const parseBinaryFileImport = async (file: File): Promise<ParsedImportResult> => {
  const ext = file.name.split('.').pop()?.toLowerCase() || '';

  // 1. Excel (.xlsx / .xls)
  if (ext === 'xlsx' || ext === 'xls') {
    const buffer = await file.arrayBuffer();
    const wb = XLSX.read(buffer, { type: 'array' });

    // Reassemble chunked images from 诊疗图片数据 sheet if present
    const visitImagesMap = new Map<string, string[]>();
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
          const list = visitImagesMap.get(visitId) || [];
          list.push(fullBase64);
          visitImagesMap.set(visitId, list);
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
        patientMapById.set(id, {
          id,
          name,
          gender: row['性别'] === '女' ? '女' : '男',
          age: Number(row['年龄']) || 40,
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
      if (!pName && !row['主诉'] && !row['中医诊断']) return;

      const pId = String(row['患者ID'] || `p-xlsx-auto-${Date.now()}-${idx}`);
      if (!patientMapById.has(pId)) {
        patientMapById.set(pId, {
          id: pId,
          name: pName || `Excel患者_${idx + 1}`,
          gender: row['性别'] === '女' ? '女' : '男',
          age: Number(row['年龄']) || 40,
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

      const attachedImages = visitImagesMap.get(vId) || [];

      parsedVisits.push({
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
          chiefComplaint: String(row['主诉'] || ''),
          presentIllness: String(row['现病史'] || ''),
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
        diagnosis: String(row['中医诊断'] || row['诊断'] || '中医杂病'),
        syndrome: String(row['中医证候'] || row['证候'] || ''),
        pathogenesis: String(row['病机分析'] || ''),
        formulaName: String(row['方剂名称'] || row['处方'] || '自拟方'),
        herbs,
        dosesCount: Number(row['剂数']) || 7,
        usage: String(row['煎服法'] || '水煎服'),
        advice: String(row['医嘱'] || ''),
        customContent: String(row['医生自由随记'] || ''),
        images: attachedImages,
      });
    });

    const allPatients = Array.from(patientMapById.values());
    return {
      mode: 'structured',
      patients: allPatients,
      visits: parsedVisits,
      imageCount: countImages(parsedVisits),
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

    // Check if this .docx was exported in structured 沐源医话 format
    const hasStructuredMarkers = paragraphsData.some(
      (p) => p.text.startsWith('患者档案：') || p.text.startsWith('[就诊记录]')
    );

    if (hasStructuredMarkers) {
      const parsedPatients: Patient[] = [];
      const parsedVisits: VisitRecord[] = [];
      let currentPatient: Patient | null = null;
      let currentVisit: VisitRecord | null = null;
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
        const line = para.text;
        if (line.startsWith('患者档案：')) {
          const kv = parseKvPipe(line);
          const name = kv.get('患者档案') || '导入患者';
          const pid = kv.get('患者ID') || `p-docx-${Date.now()}-${parsedPatients.length}`;
          currentPatient = {
            id: pid,
            name,
            gender: kv.get('性别') === '女' ? '女' : '男',
            age: parseInt(kv.get('年龄') || '40', 10) || 40,
            phone: kv.get('电话') === '无' ? '' : kv.get('电话') || '',
            pinyin: name.toLowerCase(),
            firstVisitDate: kv.get('建档日期') || today,
            tags: (kv.get('标签') || 'DOCX导入')
              .split(/[,，]/)
              .map((t) => t.trim())
              .filter((t) => t && t !== '无'),
            allergies: kv.get('过敏史') || '无',
          };
          parsedPatients.push(currentPatient);
          currentVisit = null;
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
            diagnosis: '未填',
            syndrome: '',
            pathogenesis: '',
            formulaName: '自拟方',
            herbs: [],
            dosesCount: 7,
            usage: '水煎服',
            advice: '',
            images: [],
          };
          parsedVisits.push(currentVisit);
          continue;
        }

        if (currentVisit) {
          if (para.images.length > 0) {
            currentVisit.images = [...(currentVisit.images || []), ...para.images];
          }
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
                currentVisit.diagnosis = cleanVal || '未填';
              }
            } else if (label === '病机分析') {
              currentVisit.pathogenesis = cleanVal;
            } else if (label === '处方名称') {
              const m = cleanVal.match(/^(.+?)（(\d+)剂）$/);
              if (m) {
                currentVisit.formulaName = m[1].trim();
                currentVisit.dosesCount = parseInt(m[2], 10) || 7;
              } else {
                currentVisit.formulaName = cleanVal || '自拟方';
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
              currentVisit.usage = cleanVal || '水煎服';
            } else if (label === '医嘱') {
              currentVisit.advice = cleanVal;
            } else if (label === '医生自由补充随记') {
              currentVisit.customContent = cleanVal;
            }
          }
        }
      }

      if (parsedPatients.length > 0 && parsedVisits.length > 0) {
        return {
          mode: 'structured',
          patients: parsedPatients,
          visits: parsedVisits,
          imageCount: countImages(parsedVisits),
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
