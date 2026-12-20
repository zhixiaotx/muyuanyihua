import { blobToDataUrl, computeSha256Blob, dataUrlToBlob } from './hashUtil';

export interface ProcessedMediaResult {
  dataUrl: string;
  hash: string;
  mime: string;
  size: number;
  thumbDataUrl: string;
  thumbHash: string;
  thumbMime: string;
}

const detectCanvasWebpSupport = (): boolean => {
  if (typeof document === 'undefined') return false;
  try {
    const c = document.createElement('canvas');
    c.width = 2;
    c.height = 2;
    return c.toDataURL('image/webp').startsWith('data:image/webp');
  } catch {
    return false;
  }
};

const renderResizedCanvasBlob = (
  img: HTMLImageElement,
  maxEdge: number,
  targetMime: 'image/webp' | 'image/jpeg',
  quality: number
): Promise<{ blob: Blob; dataUrl: string }> =>
  new Promise((resolve, reject) => {
    const w = img.naturalWidth || maxEdge;
    const h = img.naturalHeight || maxEdge;
    const ratio = Math.min(maxEdge / w, maxEdge / h, 1);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(w * ratio));
    canvas.height = Math.max(1, Math.round(h * ratio));
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      reject(new Error('无法创建 Canvas 上下文'));
      return;
    }
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    const finalizeFromDataUrl = async () => {
      const dataUrl = canvas.toDataURL(targetMime, quality);
      const blob = await dataUrlToBlob(dataUrl);
      resolve({ blob, dataUrl });
    };

    if (typeof canvas.toBlob === 'function') {
      canvas.toBlob(
        async (blob) => {
          if (blob && blob.size > 0) {
            const dataUrl = await blobToDataUrl(blob);
            resolve({ blob, dataUrl });
          } else {
            void finalizeFromDataUrl().catch(reject);
          }
        },
        targetMime,
        quality
      );
    } else {
      void finalizeFromDataUrl().catch(reject);
    }
  });

/**
 * 统一图片压缩与哈希流水线：
 * 1. Canvas 等比缩放到最长边 <= 1920px，优先输出 WebP（不支持则自动降级 JPEG）；
 * 2. 同步生成最长边 <= 320px 轻量缩略图用于列表快速预览；
 * 3. 严格对压缩后的二进制计算 SHA-256（确保本地与云端策略一致、跨端去重）；
 * 4. 提前调用 storageApi.saveAsset 写入本地 assets 目录，直接命中去重。
 */
export const processMediaImageFile = async (
  file: Blob,
  options?: { maxEdge?: number; thumbMaxEdge?: number; quality?: number; persistToStorage?: boolean }
): Promise<ProcessedMediaResult | null> => {
  const maxEdge = options?.maxEdge ?? 1920;
  const thumbMaxEdge = options?.thumbMaxEdge ?? 320;
  const quality = options?.quality ?? 0.85;
  const persist = options?.persistToStorage !== false;

  const rawDataUrl = await new Promise<string>((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => resolve('');
    reader.readAsDataURL(file);
  });
  if (!rawDataUrl) return null;

  const targetMime: 'image/webp' | 'image/jpeg' = detectCanvasWebpSupport()
    ? 'image/webp'
    : 'image/jpeg';

  const img = await new Promise<HTMLImageElement | null>((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = rawDataUrl;
  });

  if (!img) {
    const hash = await computeSha256Blob(file);
    return {
      dataUrl: rawDataUrl,
      hash,
      mime: file.type || 'image/jpeg',
      size: file.size,
      thumbDataUrl: rawDataUrl,
      thumbHash: hash,
      thumbMime: file.type || 'image/jpeg',
    };
  }

  let mainRendered: { blob: Blob; dataUrl: string };
  let thumbRendered: { blob: Blob; dataUrl: string };

  try {
    mainRendered = await renderResizedCanvasBlob(img, maxEdge, targetMime, quality);
    thumbRendered = await renderResizedCanvasBlob(img, thumbMaxEdge, targetMime, 0.72);
  } catch {
    const fallbackHash = await computeSha256Blob(file);
    return {
      dataUrl: rawDataUrl,
      hash: fallbackHash,
      mime: file.type || 'image/jpeg',
      size: file.size,
      thumbDataUrl: rawDataUrl,
      thumbHash: fallbackHash,
      thumbMime: file.type || 'image/jpeg',
    };
  }

  // SHA-256 严格对压缩后的二进制计算
  const [hash, thumbHash] = await Promise.all([
    computeSha256Blob(mainRendered.blob),
    computeSha256Blob(thumbRendered.blob),
  ]);

  if (persist) {
    try {
      const { storageApi } = await import('./storageApi');
      await Promise.all([
        storageApi.saveAsset(mainRendered.blob),
        storageApi.saveAsset(thumbRendered.blob),
      ]);
    } catch {
      // Fallback: caller still receives compressed dataUrl + hash
    }
  }

  return {
    dataUrl: mainRendered.dataUrl,
    hash,
    mime: mainRendered.blob.type || targetMime,
    size: mainRendered.blob.size,
    thumbDataUrl: thumbRendered.dataUrl,
    thumbHash,
    thumbMime: thumbRendered.blob.type || targetMime,
  };
};

export const compressConsultationImageFile = async (file: File): Promise<string> => {
  const res = await processMediaImageFile(file, {
    maxEdge: 1920,
    thumbMaxEdge: 320,
    quality: 0.85,
    persistToStorage: true,
  });
  return res?.dataUrl || '';
};
