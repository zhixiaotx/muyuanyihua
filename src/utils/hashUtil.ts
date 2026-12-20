export const ALL_MEDIA_EXTENSIONS = [
  'jpg',
  'jpeg',
  'png',
  'webp',
  'gif',
  'bmp',
  'svg',
  'mp4',
  'mov',
  'webm',
  'mkv',
  'avi',
  '3gp',
] as const;

export const extensionFromMime = (mime?: string): string => {
  const m = (mime || '').toLowerCase().split(';')[0].trim();
  if (m === 'image/png') return 'png';
  if (m === 'image/webp') return 'webp';
  if (m === 'image/gif') return 'gif';
  if (m === 'image/bmp') return 'bmp';
  if (m === 'image/svg+xml') return 'svg';
  if (m === 'video/mp4') return 'mp4';
  if (m === 'video/quicktime') return 'mov';
  if (m === 'video/webm') return 'webm';
  if (m === 'video/x-matroska') return 'mkv';
  if (m === 'video/x-msvideo') return 'avi';
  if (m === 'video/3gpp') return '3gp';
  return 'jpg';
};

export const mimeFromExtension = (filename: string): string => {
  const ext = filename.split('.').pop()?.toLowerCase() || '';
  if (ext === 'png') return 'image/png';
  if (ext === 'webp') return 'image/webp';
  if (ext === 'gif') return 'image/gif';
  if (ext === 'bmp') return 'image/bmp';
  if (ext === 'svg') return 'image/svg+xml';
  if (ext === 'mp4') return 'video/mp4';
  if (ext === 'mov') return 'video/quicktime';
  if (ext === 'webm') return 'video/webm';
  if (ext === 'mkv') return 'video/x-matroska';
  if (ext === 'avi') return 'video/x-msvideo';
  if (ext === '3gp') return 'video/3gpp';
  return 'image/jpeg';
};

/**
 * 优先按二进制文件头 Magic Bytes 嗅探真实 MIME，而不是只靠文件名后缀
 */
export const sniffMimeFromBytes = (bytes: Uint8Array, fallbackName = ''): string => {
  if (bytes.length >= 12) {
    // PNG: 89 50 4E 47 0D 0A 1A 0A
    if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
      return 'image/png';
    }
    // JPEG: FF D8 FF
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
      return 'image/jpeg';
    }
    // WEBP: RIFF....WEBP
    if (
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
    ) {
      return 'image/webp';
    }
    // AVI: RIFF....AVI
    if (
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x41 &&
      bytes[9] === 0x56 &&
      bytes[10] === 0x49
    ) {
      return 'video/x-msvideo';
    }
    // GIF: GIF8
    if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) {
      return 'image/gif';
    }
    // WebM / MKV: 1A 45 DF A3
    if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) {
      return 'video/webm';
    }
    // ISO Base Media (MP4 / QuickTime MOV / 3GP): "ftyp" at offset 4
    if (bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) {
      const brand = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
      if (brand.startsWith('qt')) return 'video/quicktime';
      if (brand.startsWith('3g')) return 'video/3gpp';
      return 'video/mp4';
    }
  }
  if (bytes.length >= 2 && bytes[0] === 0x42 && bytes[1] === 0x4d) {
    return 'image/bmp';
  }
  if (bytes.length >= 5) {
    const head = new TextDecoder().decode(bytes.subarray(0, Math.min(256, bytes.length))).trimStart();
    if (head.startsWith('<svg') || (head.startsWith('<?xml') && head.includes('<svg'))) {
      return 'image/svg+xml';
    }
  }
  return fallbackName ? mimeFromExtension(fallbackName) : 'application/octet-stream';
};

export interface EncryptedBinaryEnvelope {
  format: 'muyuan-e2ee-bin-v1';
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  salt: string;
  iv: string;
  ciphertext: string;
}

const uint8ToB64Chunked = (bytes: Uint8Array): string => {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
};

const b64ToUint8 = (b64: string): Uint8Array => {
  const clean = b64.replace(/\s+/g, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
};

const deriveAesGcmKey = async (
  passphrase: string,
  salt: Uint8Array,
  iterations = 100000
): Promise<CryptoKey> => {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error('当前环境不支持 WebCrypto AES-256-GCM 加密接口');
  }
  const keyMat = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations,
      hash: 'SHA-256',
    },
    keyMat,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
};

export const encryptBytesWithPassphrase = async (
  bytes: Uint8Array,
  passphrase: string
): Promise<Blob> => {
  if (!passphrase || passphrase.length < 4) {
    throw new Error('加密密码至少需要 4 个字符');
  }
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesGcmKey(passphrase, salt, 100000);
  const cipher = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    bytes as BufferSource
  );
  const env: EncryptedBinaryEnvelope = {
    format: 'muyuan-e2ee-bin-v1',
    kdf: 'PBKDF2-SHA256',
    iterations: 100000,
    salt: uint8ToB64Chunked(salt),
    iv: uint8ToB64Chunked(iv),
    ciphertext: uint8ToB64Chunked(new Uint8Array(cipher)),
  };
  return new Blob([`MUYUAN_E2EE_ZIP_V1:${JSON.stringify(env)}`], {
    type: 'application/octet-stream',
  });
};

export const isEncryptedBinaryBlob = async (blob: Blob): Promise<boolean> => {
  const head = new TextDecoder().decode(await blob.slice(0, 32).arrayBuffer());
  return head.startsWith('MUYUAN_E2EE_ZIP_V1:');
};

export const decryptBlobWithPassphrase = async (
  blob: Blob,
  passphrase: string
): Promise<Blob> => {
  const text = await blob.text();
  if (!text.startsWith('MUYUAN_E2EE_ZIP_V1:')) {
    return blob;
  }
  if (!passphrase) {
    throw new Error('该 ZIP 备份包已加密，请输入备份加密密码后再导入');
  }
  let env: EncryptedBinaryEnvelope;
  try {
    env = JSON.parse(text.slice('MUYUAN_E2EE_ZIP_V1:'.length)) as EncryptedBinaryEnvelope;
  } catch {
    throw new Error('加密备份包格式损坏');
  }
  try {
    const salt = b64ToUint8(env.salt);
    const iv = b64ToUint8(env.iv);
    const ciphertext = b64ToUint8(env.ciphertext);
    const key = await deriveAesGcmKey(passphrase, salt, env.iterations || 100000);
    const decrypted = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv as BufferSource },
      key,
      ciphertext as BufferSource
    );
    return new Blob([decrypted], { type: 'application/zip' });
  } catch {
    throw new Error('ZIP 解密失败：密码错误或备份文件已损坏');
  }
};

export const computeSha256Bytes = async (bytes: Uint8Array): Promise<string> => {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    const hashBuf = await crypto.subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(hashBuf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Deterministic fallback when SubtleCrypto is unavailable (e.g. plain HTTP non-localhost)
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < bytes.length; i++) {
    h1 ^= bytes[i];
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= bytes[i] ^ (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
};

export const computeSha256Blob = async (blob: Blob): Promise<string> => {
  const buf = await blob.arrayBuffer();
  return computeSha256Bytes(new Uint8Array(buf));
};

export const dataUrlToBlob = async (dataUrl: string): Promise<Blob> => {
  const trimmed = (dataUrl || '').trim();
  const match = trimmed.match(/^data:([^;,]+)?(?:;base64)?,(.*)$/i);
  if (match && /^data:[^;]*;base64,/i.test(trimmed)) {
    const mime = match[1] || 'image/jpeg';
    const b64 = match[2].replace(/\s+/g, '');
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: mime });
  }
  const res = await fetch(trimmed);
  return res.blob();
};

export const blobToDataUrl = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('无法读取图片二进制流'));
      }
    };
    reader.onerror = () => reject(reader.error || new Error('读取图片失败'));
    reader.readAsDataURL(blob);
  });

export const blobToBase64 = async (blob: Blob): Promise<string> => {
  const dataUrl = await blobToDataUrl(blob);
  const commaIdx = dataUrl.indexOf(',');
  return commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
};

export const base64ToBlob = (base64: string, mime = 'image/jpeg'): Blob => {
  const clean = base64.replace(/^data:[^,]+,/, '').replace(/\s+/g, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
};
