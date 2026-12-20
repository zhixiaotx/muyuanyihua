import { Capacitor, CapacitorHttp, registerPlugin } from '@capacitor/core';
import {
  CloudSyncConfig,
  FormulaTemplate,
  Patient,
  SyncLogEntry,
  SyncProvider,
  TombstoneRecord,
  VisitRecord,
} from '../types';
import {
  appendSyncLog,
  createLocalSnapshot,
  saveCloudSyncConfig,
} from './storageEngine';
import {
  CleanExportVisitRecord,
  normalizeVisitRecord,
  toCleanExportVisit,
} from './exportImport';
import { normalizeFormulaTemplate } from './formulaImport';
import {
  computeSha256Blob,
  dataUrlToBlob,
  extensionFromMime,
  sniffMimeFromBytes,
} from './hashUtil';

export interface SyncBundlePayload {
  schema: 'muyuan-sync-v2';
  exportedAt: number;
  deviceId: string;
  patients: Patient[];
  visits: VisitRecord[];
  customFormulas?: FormulaTemplate[];
  tombstones: TombstoneRecord[];
}

interface SerializedSyncBundlePayload {
  schema: 'muyuan-sync-v2';
  exportedAt: number;
  deviceId: string;
  patients: Patient[];
  visits: CleanExportVisitRecord[];
  customFormulas?: FormulaTemplate[];
  tombstones: TombstoneRecord[];
}

interface E2EEEnvelope {
  format: 'muyuan-e2ee-v1';
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  salt: string;
  iv: string;
  ciphertext: string;
}

export interface SyncExecutionResult {
  success: boolean;
  patients: Patient[];
  visits: VisitRecord[];
  customFormulas: FormulaTemplate[];
  tombstones: TombstoneRecord[];
  changedLocal: boolean;
  uploadedRemote: boolean;
  message: string;
  details: string;
  updatedConfig: CloudSyncConfig;
  logEntry: SyncLogEntry;
}

interface HttpResult {
  ok: boolean;
  status: number;
  text: string;
}

interface NativeWebDavHttpPlugin {
  request(options: {
    url: string;
    method: string;
    headers?: Record<string, string>;
    body?: string;
    connectTimeout?: number;
    readTimeout?: number;
  }): Promise<{
    status: number;
    data: string;
    headers?: Record<string, string>;
  }>;
}

const NativeWebDavHttp = registerPlugin<NativeWebDavHttpPlugin>('WebDavHttp');

const SYNC_FILENAME_PLAIN = 'muyuan-ehr-sync.json';
const SYNC_FILENAME_ENC = 'muyuan-ehr-sync.enc.json';
const ASSETS_MANIFEST_FILENAME = 'muyuan-assets-manifest.json';

/**
 * 确定性 64-bit 内容签名（忽略 updatedAt/createdAt），用于“优先比对内容哈希而非盲信时间戳”
 */
const stableHashString = (str: string): string => {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= code ^ (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
};

const computeEntityContentSig = (obj: unknown): string => {
  if (!obj || typeof obj !== 'object') return stableHashString(String(obj ?? ''));
  const clone: Record<string, unknown> = {};
  for (const key of Object.keys(obj as Record<string, unknown>).sort()) {
    if (key === 'updatedAt' || key === 'createdAt') continue;
    clone[key] = (obj as Record<string, unknown>)[key];
  }
  return stableHashString(JSON.stringify(clone));
};

const isSafeHttpUrl = (rawUrl: string): boolean => {
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
};

const isUnsupportedHttpMethodError = (err: unknown): boolean => {
  const msg = err instanceof Error ? err.message : String(err || '');
  return /Expected one of|ProtocolException|invalid method|unsupported method|unknown method/i.test(
    msg
  );
};

const hasNativeWebDavPlugin = (): boolean => {
  try {
    return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('WebDavHttp');
  } catch {
    return false;
  }
};

const applyOptionalCorsProxy = (targetUrl: string, corsProxyUrl?: string): string => {
  if (Capacitor.isNativePlatform()) {
    return targetUrl;
  }
  const proxy = (corsProxyUrl || '').trim();
  if (!proxy || !isSafeHttpUrl(proxy)) {
    return targetUrl;
  }
  if (proxy.includes('{url}')) {
    return proxy.replace('{url}', encodeURIComponent(targetUrl));
  }
  if (proxy.endsWith('=') || proxy.endsWith('?')) {
    return `${proxy}${encodeURIComponent(targetUrl)}`;
  }
  return `${proxy.replace(/\/+$/, '')}/${targetUrl}`;
};

const crossPlatformRequest = async (options: {
  url: string;
  method: string;
  headers?: Record<string, string>;
  body?: string;
  corsProxyUrl?: string;
}): Promise<HttpResult> => {
  if (!isSafeHttpUrl(options.url)) {
    throw new Error('服务器地址必须以 https:// 或 http:// 开头');
  }

  const methodUpper = options.method.toUpperCase();
  const finalUrl = applyOptionalCorsProxy(options.url, options.corsProxyUrl);

  if (Capacitor.isNativePlatform()) {
    if (hasNativeWebDavPlugin()) {
      try {
        const res = await NativeWebDavHttp.request({
          url: options.url,
          method: methodUpper,
          headers: options.headers || {},
          body: options.body,
          connectTimeout: 15000,
          readTimeout: 60000,
        });
        const text = typeof res.data === 'string' ? res.data : res.data == null ? '' : String(res.data);
        return {
          ok: res.status >= 200 && res.status < 300,
          status: res.status,
          text,
        };
      } catch (nativeErr) {
        const errCode = (nativeErr as { code?: string } | null)?.code;
        if (errCode !== 'UNIMPLEMENTED') {
          throw nativeErr;
        }
      }
    }

    const res = await CapacitorHttp.request({
      url: options.url,
      method: methodUpper,
      headers: options.headers || {},
      data: options.body,
      responseType: 'text',
      connectTimeout: 15000,
      readTimeout: 45000,
    });
    const text =
      typeof res.data === 'string'
        ? res.data
        : res.data == null
          ? ''
          : JSON.stringify(res.data);
    return {
      ok: res.status >= 200 && res.status < 300,
      status: res.status,
      text,
    };
  }

  try {
    const res = await fetch(finalUrl, {
      method: methodUpper,
      headers: options.headers,
      body: options.body,
    });
    const text = await res.text();
    return {
      ok: res.ok,
      status: res.status,
      text,
    };
  } catch (err) {
    if (err instanceof TypeError) {
      throw new Error(
        '网页端请求被浏览器跨域 (CORS) 拦截。请确认网盘开启了 CORS 跨域允许、填写 Web CORS 代理地址，或直接使用安卓 APK / 桌面客户端同步（原生零跨域限制）。'
      );
    }
    throw err;
  }
};

// ==================== Base64 / UTF-8 / SHA-256 工具 ====================

const uint8ToBase64 = (bytes: Uint8Array): string => {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
};

const base64ToUint8 = (base64: string): Uint8Array => {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
};

const utf8Base64 = (str: string): string => {
  const bytes = new TextEncoder().encode(str);
  return uint8ToBase64(bytes);
};

const toHex = (buffer: ArrayBuffer | Uint8Array): string => {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
};

const sha256Hex = async (input: string | Uint8Array): Promise<string> => {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const data = typeof input === 'string' ? new TextEncoder().encode(input) : input;
    const digest = await crypto.subtle.digest('SHA-256', data as BufferSource);
    return toHex(digest);
  }
  const str = typeof input === 'string' ? input : new TextDecoder().decode(input);
  let hash = 2166136261;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
};

const hmacSha256 = async (key: Uint8Array | ArrayBuffer, data: string): Promise<ArrayBuffer> => {
  const rawKey = key instanceof Uint8Array ? key : new Uint8Array(key);
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    rawKey as BufferSource,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  return crypto.subtle.sign('HMAC', cryptoKey, new TextEncoder().encode(data));
};

// ==================== Moodiary 风格端到端加密 (AES-256-GCM) ====================

const deriveAesKey = async (
  passphrase: string,
  salt: Uint8Array,
  iterations = 100000
): Promise<CryptoKey> => {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error('当前环境不支持 WebCrypto 加密接口（需在 HTTPS / localhost 或安卓 APK 中运行）');
  }
  const keyMaterial = await crypto.subtle.importKey(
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
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
};

const encryptBundleText = async (plainText: string, passphrase: string): Promise<string> => {
  if (!passphrase || passphrase.length < 4) {
    throw new Error('端到端加密密钥至少需要 4 个字符');
  }
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(passphrase, salt, 100000);
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    new TextEncoder().encode(plainText)
  );
  const envelope: E2EEEnvelope = {
    format: 'muyuan-e2ee-v1',
    kdf: 'PBKDF2-SHA256',
    iterations: 100000,
    salt: uint8ToBase64(salt),
    iv: uint8ToBase64(iv),
    ciphertext: uint8ToBase64(new Uint8Array(encrypted)),
  };
  return JSON.stringify(envelope);
};

const decryptBundleText = async (rawText: string, passphrase: string): Promise<SyncBundlePayload> => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('云端同步文件格式损坏，无法解析为 JSON');
  }

  if (
    parsed &&
    typeof parsed === 'object' &&
    (parsed as E2EEEnvelope).format === 'muyuan-e2ee-v1'
  ) {
    if (!passphrase) {
      throw new Error('云端数据已开启端到端加密，请先开启并输入正确的 E2EE 解密密码');
    }
    const env = parsed as E2EEEnvelope;
    try {
      const salt = base64ToUint8(env.salt);
      const iv = base64ToUint8(env.iv);
      const ciphertext = base64ToUint8(env.ciphertext);
      const key = await deriveAesKey(passphrase, salt, env.iterations || 100000);
      const decrypted = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: iv as BufferSource },
        key,
        ciphertext as BufferSource
      );
      const decoded = new TextDecoder().decode(decrypted);
      parsed = JSON.parse(decoded);
    } catch {
      throw new Error('端到端解密失败：加密密钥不正确或云端密文已损坏');
    }
  }

  const obj = parsed as Partial<SyncBundlePayload>;
  if (!obj || !Array.isArray(obj.patients) || !Array.isArray(obj.visits)) {
    throw new Error('云端数据缺少患者或医案数组结构');
  }

  return {
    schema: 'muyuan-sync-v2',
    exportedAt: obj.exportedAt || Date.now(),
    deviceId: obj.deviceId || 'remote',
    patients: obj.patients,
    visits: obj.visits.map(normalizeVisitRecord),
    customFormulas: Array.isArray(obj.customFormulas)
      ? obj.customFormulas.map((f, idx) => normalizeFormulaTemplate(f, idx))
      : [],
    tombstones: Array.isArray(obj.tombstones) ? obj.tombstones : [],
  };
};

// ==================== WebDAV 适配器 ====================

const normalizeWebDAVBaseUrl = (rawUrl: string): string => {
  const trimmed = rawUrl.trim();
  try {
    const parsed = new URL(trimmed);
    if (
      parsed.hostname.toLowerCase() === 'dav.jianguoyun.com' &&
      (parsed.pathname === '' || parsed.pathname === '/')
    ) {
      parsed.pathname = '/dav';
    }
    return parsed.toString().replace(/\/+$/, '');
  } catch {
    return trimmed.replace(/\/+$/, '');
  }
};

const buildWebDAVUrls = (config: CloudSyncConfig, fileName: string) => {
  const baseUrl = normalizeWebDAVBaseUrl(config.webdav.url);
  const rawRemote = (config.webdav.remotePath ?? '/muyuan-ehr').trim();
  const cleanFolder =
    rawRemote === '/'
      ? ''
      : (rawRemote || '/muyuan-ehr').replace(/^\/+|\/+$/g, '');
  const encodedSegments = cleanFolder
    ? cleanFolder
        .split('/')
        .filter(Boolean)
        .map((seg) => encodeURIComponent(seg))
    : [];
  const dirUrl = encodedSegments.length ? `${baseUrl}/${encodedSegments.join('/')}` : baseUrl;
  const displayDirUrl = cleanFolder ? `${baseUrl}/${cleanFolder}` : baseUrl;
  const fileUrl = `${dirUrl}/${encodeURIComponent(fileName)}`;
  const authHeader = `Basic ${utf8Base64(`${config.webdav.username.trim()}:${config.webdav.password}`)}`;
  return { baseUrl, cleanFolder, dirUrl, displayDirUrl, fileUrl, authHeader };
};

const ensureWebDAVDirectory = async (
  config: CloudSyncConfig
): Promise<{ dirReady: boolean; fallbackWarning?: string }> => {
  const { baseUrl, cleanFolder, displayDirUrl, authHeader } = buildWebDAVUrls(
    config,
    SYNC_FILENAME_PLAIN
  );
  if (!cleanFolder) {
    return { dirReady: true };
  }

  const segments = cleanFolder.split('/').filter(Boolean);
  let currentPath = baseUrl;
  for (const seg of segments) {
    currentPath = `${currentPath}/${encodeURIComponent(seg)}`;
    try {
      const res = await crossPlatformRequest({
        url: currentPath,
        method: 'MKCOL',
        headers: {
          Authorization: authHeader,
        },
        corsProxyUrl: config.webdav.corsProxyUrl,
      });

      if (res.status === 401) {
        throw new Error('WebDAV 登录鉴权失败（HTTP 401），坚果云用户请使用“应用专用密码”');
      }
      if (res.status === 403 || res.status === 409) {
        // 部分网盘对已存在目录执行 MKCOL 时会返回 403/409，先探测目录是否已存在
        const checkExisting = await crossPlatformRequest({
          url: `${currentPath}/`,
          method: 'GET',
          headers: { Authorization: authHeader },
          corsProxyUrl: config.webdav.corsProxyUrl,
        });
        if (
          checkExisting.ok ||
          checkExisting.status === 207 ||
          checkExisting.status === 405
        ) {
          continue;
        }
        if (checkExisting.status === 401 || res.status === 403) {
          throw new Error(`WebDAV 认证或目录写入权限不足（HTTP ${res.status}），请检查账号或应用专用密码`);
        }
        throw new Error(`创建远端同步目录失败（HTTP ${res.status}）：${displayDirUrl}`);
      }
      // 200/201 Created, 204, 301/302 redirect, 405 Method Not Allowed (already exists)
      if (
        !res.ok &&
        res.status !== 201 &&
        res.status !== 204 &&
        res.status !== 301 &&
        res.status !== 302 &&
        res.status !== 405
      ) {
        throw new Error(`创建远端目录响应异常（HTTP ${res.status}）`);
      }
    } catch (err) {
      if (!isUnsupportedHttpMethodError(err)) {
        throw err;
      }

      // 纯 CapacitorHttp (Android HttpURLConnection) 不支持 MKCOL 时，用 GET 检查目录是否已存在
      const checkDir = await crossPlatformRequest({
        url: `${currentPath}/`,
        method: 'GET',
        headers: {
          Authorization: authHeader,
        },
        corsProxyUrl: config.webdav.corsProxyUrl,
      });

      if (checkDir.status === 401 || checkDir.status === 403) {
        throw new Error(`WebDAV 认证失败（HTTP ${checkDir.status}），请检查账号或应用专用密码`);
      }
      if (checkDir.ok || checkDir.status === 207 || checkDir.status === 405) {
        continue;
      }

      return {
        dirReady: false,
        fallbackWarning: `当前通道无法自动新建目录（MKCOL 受限）。请先在坚果云/网盘中手动新建「${cleanFolder}」文件夹，或将“云端同步目录名”设为 /，也可更新安装最新版 GitHub Actions 打包的安卓 APK。`,
      };
    }
  }

  return { dirReady: true };
};

const testWebDAV = async (config: CloudSyncConfig): Promise<string> => {
  if (!config.webdav.url.trim() || !config.webdav.username.trim() || !config.webdav.password) {
    throw new Error('请填写完整的 WebDAV 服务器地址、用户名及应用密码');
  }
  const { baseUrl, displayDirUrl, fileUrl, authHeader } = buildWebDAVUrls(
    config,
    SYNC_FILENAME_PLAIN
  );

  let verified = false;
  try {
    const probe = await crossPlatformRequest({
      url: `${baseUrl}/`,
      method: 'PROPFIND',
      headers: {
        Authorization: authHeader,
        Depth: '0',
        'Content-Type': 'application/xml; charset=utf-8',
      },
      body: '<?xml version="1.0" encoding="utf-8"?><d:propfind xmlns:d="DAV:"><d:prop><d:resourcetype/></d:prop></d:propfind>',
      corsProxyUrl: config.webdav.corsProxyUrl,
    });

    if (probe.status === 401 || probe.status === 403) {
      throw new Error(`WebDAV 登录鉴权失败（HTTP ${probe.status}），坚果云用户请务必使用网页端生成的“应用专用密码”`);
    }
    if (probe.ok || probe.status === 207) {
      verified = true;
    } else if (probe.status !== 405 && probe.status !== 501) {
      throw new Error(`WebDAV 服务响应异常（HTTP ${probe.status}）`);
    }
  } catch (err) {
    if (!isUnsupportedHttpMethodError(err)) {
      throw err;
    }
  }

  // 当底层 HTTP 通道不支持 PROPFIND（或网关返回 405/501）时，降级使用标准 GET / OPTIONS 验证连通与鉴权
  if (!verified) {
    const getRoot = await crossPlatformRequest({
      url: `${baseUrl}/`,
      method: 'GET',
      headers: {
        Authorization: authHeader,
      },
      corsProxyUrl: config.webdav.corsProxyUrl,
    });

    if (getRoot.status === 401 || getRoot.status === 403) {
      throw new Error(`WebDAV 登录鉴权失败（HTTP ${getRoot.status}），坚果云用户请务必使用“应用专用密码”`);
    }

    if (getRoot.ok || getRoot.status === 204 || getRoot.status === 207) {
      verified = true;
    } else if (getRoot.status === 405 || getRoot.status === 400 || getRoot.status === 501) {
      const getFileProbe = await crossPlatformRequest({
        url: fileUrl,
        method: 'GET',
        headers: {
          Authorization: authHeader,
        },
        corsProxyUrl: config.webdav.corsProxyUrl,
      });
      if (getFileProbe.status === 401 || getFileProbe.status === 403) {
        throw new Error(`WebDAV 登录鉴权失败（HTTP ${getFileProbe.status}），坚果云用户请务必使用“应用专用密码”`);
      }
      if (getFileProbe.ok || getFileProbe.status === 404) {
        verified = true;
      } else {
        throw new Error(`WebDAV 服务响应异常（HTTP ${getFileProbe.status}）`);
      }
    } else {
      throw new Error(`WebDAV 服务响应异常（HTTP ${getRoot.status}）`);
    }
  }

  const dirResult = await ensureWebDAVDirectory(config);
  if (!dirResult.dirReady && dirResult.fallbackWarning) {
    throw new Error(`账号与服务器连接成功，但${dirResult.fallbackWarning}`);
  }
  return `WebDAV 连接成功，同步目录就绪：${displayDirUrl}`;
};

const pullWebDAV = async (config: CloudSyncConfig): Promise<SyncBundlePayload | null> => {
  const candidates = config.e2eeEnabled
    ? [SYNC_FILENAME_ENC, SYNC_FILENAME_PLAIN]
    : [SYNC_FILENAME_PLAIN, SYNC_FILENAME_ENC];

  for (const fname of candidates) {
    const { fileUrl, authHeader } = buildWebDAVUrls(config, fname);
    const res = await crossPlatformRequest({
      url: fileUrl,
      method: 'GET',
      headers: {
        Authorization: authHeader,
      },
      corsProxyUrl: config.webdav.corsProxyUrl,
    });

    if (res.status === 404) {
      continue;
    }
    if (res.status === 401 || res.status === 403) {
      throw new Error(`WebDAV 鉴权失败（HTTP ${res.status}），坚果云请确认使用的是应用专用密码`);
    }
    if (!res.ok) {
      throw new Error(`读取 WebDAV 云端备份失败（HTTP ${res.status}）`);
    }
    if (!res.text.trim()) {
      return null;
    }
    return decryptBundleText(res.text, config.e2eePassphrase);
  }

  return null;
};

const pushWebDAV = async (config: CloudSyncConfig, payloadText: string): Promise<void> => {
  const dirResult = await ensureWebDAVDirectory(config);
  const fileName = config.e2eeEnabled ? SYNC_FILENAME_ENC : SYNC_FILENAME_PLAIN;
  const { fileUrl, cleanFolder, authHeader } = buildWebDAVUrls(config, fileName);

  const res = await crossPlatformRequest({
    url: fileUrl,
    method: 'PUT',
    headers: {
      Authorization: authHeader,
      'Content-Type': 'application/json; charset=utf-8',
    },
    body: payloadText,
    corsProxyUrl: config.webdav.corsProxyUrl,
  });

  if (res.status === 401 || res.status === 403) {
    throw new Error(`WebDAV 写入鉴权失败（HTTP ${res.status}），请检查账号或坚果云应用专用密码`);
  }
  if (res.status === 404 || res.status === 409) {
    throw new Error(
      dirResult.fallbackWarning ||
        `写入 WebDAV 失败（HTTP ${res.status}）：远端目录「${cleanFolder || '/'}」不存在或冲突，请确认目录存在后再试`
    );
  }
  if (res.status === 423) {
    throw new Error('写入 WebDAV 失败（HTTP 423）：云端文件正在被其他客户端锁定，请稍后再试');
  }
  if (res.status === 503) {
    throw new Error('写入 WebDAV 失败（HTTP 503）：坚果云等网盘限流，请等待几秒后重试');
  }
  if (!res.ok && res.status !== 201 && res.status !== 204) {
    throw new Error(`写入 WebDAV 失败（HTTP ${res.status}）`);
  }
};

// ==================== S3 / MinIO / R2 / OSS AWS4-HMAC-SHA256 适配器 ====================

const encodeRfc3986 = (str: string): string =>
  encodeURIComponent(str).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

const buildS3Target = (config: CloudSyncConfig, objectKey: string) => {
  const endpointRaw = config.s3.endpoint.trim().replace(/\/+$/, '');
  if (!isSafeHttpUrl(endpointRaw)) {
    throw new Error('S3 / MinIO Endpoint 地址无效');
  }
  const parsedEndpoint = new URL(endpointRaw);
  const cleanBucket = config.s3.bucket.trim();
  const cleanPrefix = (config.s3.prefix || '').trim().replace(/^\/+|\/+$/g, '');
  const fullKey = cleanPrefix ? `${cleanPrefix}/${objectKey}` : objectKey;
  const encodedKey = fullKey
    .split('/')
    .map((seg) => encodeRfc3986(seg))
    .join('/');

  const basePath = parsedEndpoint.pathname.replace(/\/+$/, '');
  let host = parsedEndpoint.host;
  let canonicalUri = '';

  if (config.s3.forcePathStyle) {
    canonicalUri = `${basePath}/${encodeRfc3986(cleanBucket)}/${encodedKey}`;
  } else {
    host = `${cleanBucket}.${parsedEndpoint.host}`;
    canonicalUri = `${basePath}/${encodedKey}`;
  }

  const finalUrl = `${parsedEndpoint.protocol}//${host}${canonicalUri}`;
  return {
    finalUrl,
    host,
    canonicalUri,
    region: config.s3.region.trim() || 'us-east-1',
  };
};

const signS3Request = async (options: {
  config: CloudSyncConfig;
  method: string;
  objectKey: string;
  bodyText?: string;
  contentType?: string;
}): Promise<{ url: string; headers: Record<string, string> }> => {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error('当前环境不支持 WebCrypto，无法生成 S3 SigV4 签名');
  }

  const { config, method, objectKey, bodyText, contentType } = options;
  const { finalUrl, host, canonicalUri, region } = buildS3Target(config, objectKey);

  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = await sha256Hex(bodyText || '');

  const headerPairs: [string, string][] = [
    ['host', host],
    ['x-amz-content-sha256', payloadHash],
    ['x-amz-date', amzDate],
  ];
  if (contentType) {
    headerPairs.push(['content-type', contentType]);
  }
  headerPairs.sort((a, b) => a[0].localeCompare(b[0]));

  const canonicalHeaders = headerPairs.map(([k, v]) => `${k}:${v}\n`).join('');
  const signedHeaders = headerPairs.map(([k]) => k).join(';');

  const canonicalRequest = [
    method.toUpperCase(),
    canonicalUri,
    '', // canonical query string
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const credentialScope = `${dateStamp}/${region}/s3/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    await sha256Hex(canonicalRequest),
  ].join('\n');

  const kDate = await hmacSha256(
    new TextEncoder().encode(`AWS4${config.s3.secretAccessKey}`),
    dateStamp
  );
  const kRegion = await hmacSha256(kDate, region);
  const kService = await hmacSha256(kRegion, 's3');
  const kSigning = await hmacSha256(kService, 'aws4_request');
  const signature = toHex(await hmacSha256(kSigning, stringToSign));

  const authorization = `AWS4-HMAC-SHA256 Credential=${config.s3.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const outHeaders: Record<string, string> = {
    Authorization: authorization,
    'x-amz-date': amzDate,
    'x-amz-content-sha256': payloadHash,
  };
  if (contentType) {
    outHeaders['Content-Type'] = contentType;
  }

  return { url: finalUrl, headers: outHeaders };
};

const testS3 = async (config: CloudSyncConfig): Promise<string> => {
  const s3 = config.s3;
  if (!s3.endpoint.trim() || !s3.bucket.trim() || !s3.accessKeyId.trim() || !s3.secretAccessKey) {
    throw new Error('请填写完整的 S3 Endpoint、Bucket、AccessKey 和 SecretKey');
  }
  const objectKey = config.e2eeEnabled ? SYNC_FILENAME_ENC : SYNC_FILENAME_PLAIN;
  const signed = await signS3Request({ config, method: 'GET', objectKey });
  const res = await crossPlatformRequest({
    url: signed.url,
    method: 'GET',
    headers: signed.headers,
    corsProxyUrl: s3.corsProxyUrl,
  });

  if (res.status === 403 || res.status === 401) {
    throw new Error(`S3 签名或密钥验证失败（HTTP ${res.status}）`);
  }
  if (res.status === 404) {
    return `S3 存储桶连接成功（桶 ${s3.bucket} 尚无同步文件，首次同步将自动创建）`;
  }
  if (!res.ok) {
    throw new Error(`S3 服务响应异常（HTTP ${res.status}）`);
  }
  return `S3 存储桶连接成功，已检测到云端医案同步文件`;
};

const pullS3 = async (config: CloudSyncConfig): Promise<SyncBundlePayload | null> => {
  const candidates = config.e2eeEnabled
    ? [SYNC_FILENAME_ENC, SYNC_FILENAME_PLAIN]
    : [SYNC_FILENAME_PLAIN, SYNC_FILENAME_ENC];

  for (const keyName of candidates) {
    const signed = await signS3Request({ config, method: 'GET', objectKey: keyName });
    const res = await crossPlatformRequest({
      url: signed.url,
      method: 'GET',
      headers: signed.headers,
      corsProxyUrl: config.s3.corsProxyUrl,
    });

    if (res.status === 404) continue;
    if (res.status === 403 || res.status === 401) {
      throw new Error(`S3 鉴权失败（HTTP ${res.status}）`);
    }
    if (!res.ok) {
      throw new Error(`读取 S3 云端备份失败（HTTP ${res.status}）`);
    }
    if (!res.text.trim()) return null;
    return decryptBundleText(res.text, config.e2eePassphrase);
  }
  return null;
};

const pushS3 = async (config: CloudSyncConfig, payloadText: string): Promise<void> => {
  const objectKey = config.e2eeEnabled ? SYNC_FILENAME_ENC : SYNC_FILENAME_PLAIN;
  const signed = await signS3Request({
    config,
    method: 'PUT',
    objectKey,
    bodyText: payloadText,
    contentType: 'application/json; charset=utf-8',
  });

  const res = await crossPlatformRequest({
    url: signed.url,
    method: 'PUT',
    headers: signed.headers,
    body: payloadText,
    corsProxyUrl: config.s3.corsProxyUrl,
  });

  if (!res.ok && res.status !== 204) {
    throw new Error(`上传到 S3 失败（HTTP ${res.status}）`);
  }
};

// ==================== Hash 优先媒体资产去重同步 (assets/<hash>.<ext>) ====================

interface RemoteAssetsManifest {
  schema: 'muyuan-assets-manifest-v1';
  updatedAt: number;
  hashes: Record<string, { ext: string; mime: string; size: number }>;
}

const syncRemoteMediaAssets = async (
  config: CloudSyncConfig,
  visits: VisitRecord[],
  customFormulas: FormulaTemplate[]
): Promise<{ uploaded: number; skipped: number }> => {
  const dataUrls: string[] = [];
  for (const v of visits) {
    if (Array.isArray(v.images)) {
      for (const u of v.images) {
        if (typeof u === 'string' && u.startsWith('data:')) dataUrls.push(u);
      }
    }
    if (v.sectionImages) {
      for (const list of [
        v.sectionImages.exam,
        v.sectionImages.diagnosis,
        v.sectionImages.prescription,
      ]) {
        if (Array.isArray(list)) {
          for (const u of list) {
            if (typeof u === 'string' && u.startsWith('data:')) dataUrls.push(u);
          }
        }
      }
    }
  }
  for (const f of customFormulas) {
    if (Array.isArray(f.images)) {
      for (const u of f.images) {
        if (typeof u === 'string' && u.startsWith('data:')) dataUrls.push(u);
      }
    }
  }

  if (dataUrls.length === 0) {
    return { uploaded: 0, skipped: 0 };
  }

  const uniqueAssets = new Map<string, { ext: string; mime: string; bytes: Uint8Array; b64: string }>();
  for (const u of dataUrls) {
    try {
      const blob = await dataUrlToBlob(u);
      const bytes = new Uint8Array(await blob.arrayBuffer());
      const hash = await computeSha256Blob(blob);
      if (uniqueAssets.has(hash)) continue;
      const mime = sniffMimeFromBytes(bytes, `asset.${extensionFromMime(blob.type)}`) || blob.type || 'image/jpeg';
      const ext = extensionFromMime(mime);
      const b64 = uint8ToBase64(bytes);
      uniqueAssets.set(hash, { ext, mime, bytes, b64 });
    } catch {
      // ignore invalid inline URL
    }
  }

  if (uniqueAssets.size === 0) {
    return { uploaded: 0, skipped: 0 };
  }

  const readManifest = async (): Promise<RemoteAssetsManifest> => {
    try {
      if (config.provider === 'webdav') {
        const { fileUrl, authHeader } = buildWebDAVUrls(config, ASSETS_MANIFEST_FILENAME);
        const res = await crossPlatformRequest({
          url: fileUrl,
          method: 'GET',
          headers: { Authorization: authHeader },
          corsProxyUrl: config.webdav.corsProxyUrl,
        });
        if (res.ok && res.text.trim()) {
          const parsed = JSON.parse(res.text) as Partial<RemoteAssetsManifest>;
          if (parsed.hashes && typeof parsed.hashes === 'object') {
            return {
              schema: 'muyuan-assets-manifest-v1',
              updatedAt: Number(parsed.updatedAt || Date.now()),
              hashes: parsed.hashes,
            };
          }
        }
      } else {
        const signed = await signS3Request({
          config,
          method: 'GET',
          objectKey: ASSETS_MANIFEST_FILENAME,
        });
        const res = await crossPlatformRequest({
          url: signed.url,
          method: 'GET',
          headers: signed.headers,
          corsProxyUrl: config.s3.corsProxyUrl,
        });
        if (res.ok && res.text.trim()) {
          const parsed = JSON.parse(res.text) as Partial<RemoteAssetsManifest>;
          if (parsed.hashes && typeof parsed.hashes === 'object') {
            return {
              schema: 'muyuan-assets-manifest-v1',
              updatedAt: Number(parsed.updatedAt || Date.now()),
              hashes: parsed.hashes,
            };
          }
        }
      }
    } catch {
      // Start fresh manifest when remote doesn't have one yet
    }
    return { schema: 'muyuan-assets-manifest-v1', updatedAt: Date.now(), hashes: {} };
  };

  const manifest = await readManifest();
  let uploaded = 0;
  let skipped = 0;

  // Ensure WebDAV assets subdirectory exists if uploading
  if (config.provider === 'webdav') {
    const { dirUrl, authHeader } = buildWebDAVUrls(config, 'assets');
    try {
      await crossPlatformRequest({
        url: `${dirUrl}/assets`,
        method: 'MKCOL',
        headers: { Authorization: authHeader },
        corsProxyUrl: config.webdav.corsProxyUrl,
      });
    } catch {
      // ignore if already exists or MKCOL restricted
    }
  }

  for (const [hash, info] of uniqueAssets.entries()) {
    if (manifest.hashes[hash]) {
      skipped++;
      continue;
    }

    const assetRelKey = `assets/${hash}.${info.ext}`;
    const bodyPayload = config.e2eeEnabled
      ? await encryptBundleText(
          JSON.stringify({ mime: info.mime, base64: info.b64 }),
          config.e2eePassphrase
        )
      : info.b64;

    if (config.provider === 'webdav') {
      const { dirUrl, authHeader } = buildWebDAVUrls(config, ASSETS_MANIFEST_FILENAME);
      const res = await crossPlatformRequest({
        url: `${dirUrl}/${assetRelKey}`,
        method: 'PUT',
        headers: {
          Authorization: authHeader,
          'Content-Type': config.e2eeEnabled ? 'application/json; charset=utf-8' : 'text/plain; charset=utf-8',
        },
        body: bodyPayload,
        corsProxyUrl: config.webdav.corsProxyUrl,
      });
      if (res.ok || res.status === 201 || res.status === 204) {
        manifest.hashes[hash] = { ext: info.ext, mime: info.mime, size: info.bytes.byteLength };
        uploaded++;
      }
    } else {
      const signed = await signS3Request({
        config,
        method: 'PUT',
        objectKey: assetRelKey,
        bodyText: bodyPayload,
        contentType: config.e2eeEnabled ? 'application/json; charset=utf-8' : 'text/plain; charset=utf-8',
      });
      const res = await crossPlatformRequest({
        url: signed.url,
        method: 'PUT',
        headers: signed.headers,
        body: bodyPayload,
        corsProxyUrl: config.s3.corsProxyUrl,
      });
      if (res.ok || res.status === 204) {
        manifest.hashes[hash] = { ext: info.ext, mime: info.mime, size: info.bytes.byteLength };
        uploaded++;
      }
    }
  }

  if (uploaded > 0) {
    manifest.updatedAt = Date.now();
    const manifestJson = JSON.stringify(manifest, null, 2);
    if (config.provider === 'webdav') {
      const { fileUrl, authHeader } = buildWebDAVUrls(config, ASSETS_MANIFEST_FILENAME);
      await crossPlatformRequest({
        url: fileUrl,
        method: 'PUT',
        headers: { Authorization: authHeader, 'Content-Type': 'application/json; charset=utf-8' },
        body: manifestJson,
        corsProxyUrl: config.webdav.corsProxyUrl,
      });
    } else {
      const signed = await signS3Request({
        config,
        method: 'PUT',
        objectKey: ASSETS_MANIFEST_FILENAME,
        bodyText: manifestJson,
        contentType: 'application/json; charset=utf-8',
      });
      await crossPlatformRequest({
        url: signed.url,
        method: 'PUT',
        headers: signed.headers,
        body: manifestJson,
        corsProxyUrl: config.s3.corsProxyUrl,
      });
    }
  }

  return { uploaded, skipped };
};

// ==================== Moodiary 风格双向增量合并算法 ====================

export const mergeSyncDatasets = (
  local: {
    patients: Patient[];
    visits: VisitRecord[];
    customFormulas?: FormulaTemplate[];
    tombstones: TombstoneRecord[];
  },
  remote: {
    patients: Patient[];
    visits: VisitRecord[];
    customFormulas?: FormulaTemplate[];
    tombstones: TombstoneRecord[];
  }
): {
  patients: Patient[];
  visits: VisitRecord[];
  customFormulas: FormulaTemplate[];
  tombstones: TombstoneRecord[];
  changedLocal: boolean;
  needsUpload: boolean;
  summaryText: string;
} => {
  const tombstoneMap = new Map<string, TombstoneRecord>();
  for (const t of [...local.tombstones, ...remote.tombstones]) {
    const prev = tombstoneMap.get(t.id);
    if (!prev || t.deletedAt > prev.deletedAt) {
      tombstoneMap.set(t.id, t);
    }
  }

  let addedPatients = 0;
  let updatedPatients = 0;
  let deletedPatients = 0;

  const localPatientMap = new Map(local.patients.map((p) => [p.id, p]));
  const remotePatientMap = new Map(remote.patients.map((p) => [p.id, p]));
  const allPatientIds = new Set([...localPatientMap.keys(), ...remotePatientMap.keys()]);
  const mergedPatients: Patient[] = [];

  for (const pid of allPatientIds) {
    const lp = localPatientMap.get(pid);
    const rp = remotePatientMap.get(pid);
    const tomb = tombstoneMap.get(`patient:${pid}`);

    let chosen: Patient | undefined;
    if (lp && rp) {
      const sameContent = computeEntityContentSig(lp) === computeEntityContentSig(rp);
      if (sameContent) {
        chosen = (rp.updatedAt || 0) >= (lp.updatedAt || 0) ? rp : lp;
      } else {
        chosen = (rp.updatedAt || 0) > (lp.updatedAt || 0) ? rp : lp;
        if ((rp.updatedAt || 0) > (lp.updatedAt || 0)) updatedPatients++;
      }
    } else if (rp) {
      chosen = rp;
      if (!tomb || tomb.deletedAt <= (rp.updatedAt || 0)) {
        addedPatients++;
      }
    } else if (lp) {
      chosen = lp;
    }

    if (chosen) {
      if (tomb && tomb.deletedAt > (chosen.updatedAt || 0)) {
        if (lp) deletedPatients++;
        continue;
      }
      mergedPatients.push(chosen);
    }
  }

  let addedVisits = 0;
  let updatedVisits = 0;
  let deletedVisits = 0;

  const validPatientIds = new Set(mergedPatients.map((p) => p.id));
  const localVisitMap = new Map(local.visits.map((v) => [v.id, v]));
  const remoteVisitMap = new Map(remote.visits.map((v) => [v.id, v]));
  const allVisitIds = new Set([...localVisitMap.keys(), ...remoteVisitMap.keys()]);
  const mergedVisits: VisitRecord[] = [];

  for (const vid of allVisitIds) {
    const lv = localVisitMap.get(vid);
    const rv = remoteVisitMap.get(vid);
    const tomb = tombstoneMap.get(`visit:${vid}`);

    let chosen: VisitRecord | undefined;
    if (lv && rv) {
      const sameContent = computeEntityContentSig(lv) === computeEntityContentSig(rv);
      if (sameContent) {
        chosen = (rv.updatedAt || 0) >= (lv.updatedAt || 0) ? rv : lv;
      } else {
        chosen = (rv.updatedAt || 0) > (lv.updatedAt || 0) ? rv : lv;
        if ((rv.updatedAt || 0) > (lv.updatedAt || 0)) updatedVisits++;
      }
    } else if (rv) {
      chosen = rv;
      if (!tomb || tomb.deletedAt <= (rv.updatedAt || 0)) {
        addedVisits++;
      }
    } else if (lv) {
      chosen = lv;
    }

    if (chosen) {
      if (tomb && tomb.deletedAt > (chosen.updatedAt || 0)) {
        if (lv) deletedVisits++;
        continue;
      }
      if (!validPatientIds.has(chosen.patientId)) {
        const ptTomb = tombstoneMap.get(`patient:${chosen.patientId}`);
        if (ptTomb && ptTomb.deletedAt > (chosen.updatedAt || 0)) {
          if (lv) deletedVisits++;
          continue;
        }
      }
      mergedVisits.push(normalizeVisitRecord(chosen));
    }
  }

  let addedFormulas = 0;
  let updatedFormulas = 0;
  let deletedFormulas = 0;

  const localFormulasList = (local.customFormulas || []).map((f, idx) =>
    normalizeFormulaTemplate(f, idx)
  );
  const remoteFormulasList = (remote.customFormulas || []).map((f, idx) =>
    normalizeFormulaTemplate(f, idx)
  );
  const localFormulaMap = new Map(localFormulasList.map((f) => [f.id, f]));
  const remoteFormulaMap = new Map(remoteFormulasList.map((f) => [f.id, f]));
  const allFormulaIds = new Set([...localFormulaMap.keys(), ...remoteFormulaMap.keys()]);
  const mergedFormulas: FormulaTemplate[] = [];

  for (const fid of allFormulaIds) {
    const lf = localFormulaMap.get(fid);
    const rf = remoteFormulaMap.get(fid);
    const tomb = tombstoneMap.get(`formula:${fid}`);

    let chosen: FormulaTemplate | undefined;
    if (lf && rf) {
      const sameContent = computeEntityContentSig(lf) === computeEntityContentSig(rf);
      if (sameContent) {
        chosen = (rf.updatedAt || 0) >= (lf.updatedAt || 0) ? rf : lf;
      } else {
        chosen = (rf.updatedAt || 0) > (lf.updatedAt || 0) ? rf : lf;
        if ((rf.updatedAt || 0) > (lf.updatedAt || 0)) updatedFormulas++;
      }
    } else if (rf) {
      chosen = rf;
      if (!tomb || tomb.deletedAt <= (rf.updatedAt || 0)) {
        addedFormulas++;
      }
    } else if (lf) {
      chosen = lf;
    }

    if (chosen) {
      if (tomb && tomb.deletedAt > (chosen.updatedAt || 0)) {
        if (lf) deletedFormulas++;
        continue;
      }
      mergedFormulas.push(chosen);
    }
  }

  mergedPatients.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  mergedVisits.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  mergedFormulas.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  const mergedTombstones = Array.from(tombstoneMap.values());

  const changedLocal =
    addedPatients > 0 ||
    updatedPatients > 0 ||
    deletedPatients > 0 ||
    addedVisits > 0 ||
    updatedVisits > 0 ||
    deletedVisits > 0 ||
    addedFormulas > 0 ||
    updatedFormulas > 0 ||
    deletedFormulas > 0 ||
    mergedTombstones.length !== local.tombstones.length;

  const remoteFingerprint = JSON.stringify({
    p: remote.patients.map((x) => `${x.id}:${computeEntityContentSig(x)}`).sort(),
    v: remote.visits.map((x) => `${x.id}:${computeEntityContentSig(x)}`).sort(),
    f: remoteFormulasList.map((x) => `${x.id}:${computeEntityContentSig(x)}`).sort(),
    t: remote.tombstones.map((x) => `${x.id}:${x.deletedAt}`).sort(),
  });
  const mergedFingerprint = JSON.stringify({
    p: mergedPatients.map((x) => `${x.id}:${computeEntityContentSig(x)}`).sort(),
    v: mergedVisits.map((x) => `${x.id}:${computeEntityContentSig(x)}`).sort(),
    f: mergedFormulas.map((x) => `${x.id}:${computeEntityContentSig(x)}`).sort(),
    t: mergedTombstones.map((x) => `${x.id}:${x.deletedAt}`).sort(),
  });

  const needsUpload = remoteFingerprint !== mergedFingerprint;

  const parts: string[] = [];
  if (addedPatients > 0) parts.push(`新增患者 ${addedPatients} 位`);
  if (updatedPatients > 0) parts.push(`更新患者 ${updatedPatients} 位`);
  if (deletedPatients > 0) parts.push(`同步删除患者 ${deletedPatients} 位`);
  if (addedVisits > 0) parts.push(`新增医案 ${addedVisits} 条`);
  if (updatedVisits > 0) parts.push(`更新医案 ${updatedVisits} 条`);
  if (deletedVisits > 0) parts.push(`同步删除医案 ${deletedVisits} 条`);
  if (addedFormulas > 0) parts.push(`新增自拟/导入方剂 ${addedFormulas} 首`);
  if (updatedFormulas > 0) parts.push(`更新方剂 ${updatedFormulas} 首`);
  if (deletedFormulas > 0) parts.push(`同步删除方剂 ${deletedFormulas} 首`);
  const summaryText = parts.length > 0 ? parts.join('、') : '本地与云端数据完全一致';

  return {
    patients: mergedPatients,
    visits: mergedVisits,
    customFormulas: mergedFormulas,
    tombstones: mergedTombstones,
    changedLocal,
    needsUpload,
    summaryText,
  };
};

// ==================== 对外暴露的高层同步方法 ====================

export const testCloudConnection = async (
  config: CloudSyncConfig
): Promise<{ ok: boolean; message: string; logEntry: SyncLogEntry }> => {
  const provider: SyncProvider = config.provider;
  try {
    const msg =
      provider === 'webdav' ? await testWebDAV(config) : await testS3(config);
    const logEntry: SyncLogEntry = {
      id: `log-${Date.now()}`,
      timestamp: Date.now(),
      provider,
      action: 'test',
      status: 'success',
      message: msg,
    };
    await appendSyncLog(logEntry);
    return { ok: true, message: msg, logEntry };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : '连接测试失败';
    const logEntry: SyncLogEntry = {
      id: `log-${Date.now()}`,
      timestamp: Date.now(),
      provider,
      action: 'test',
      status: 'error',
      message: errMsg,
    };
    await appendSyncLog(logEntry);
    return { ok: false, message: errMsg, logEntry };
  }
};

export const executeCloudSync = async (options: {
  config: CloudSyncConfig;
  mode: 'bidirectional' | 'push' | 'pull';
  patients: Patient[];
  visits: VisitRecord[];
  customFormulas?: FormulaTemplate[];
  tombstones: TombstoneRecord[];
  onProgress?: (progress: {
    phase: 'starting' | 'reading' | 'parsing' | 'importing';
    progress: number;
    title: string;
    detail?: string;
  }) => void;
}): Promise<SyncExecutionResult> => {
  const { config, mode, patients, visits, tombstones, onProgress } = options;
  const customFormulas = (options.customFormulas || []).map((f, idx) =>
    normalizeFormulaTemplate(f, idx)
  );
  const provider = config.provider;

  const report = (
    phase: 'starting' | 'reading' | 'parsing' | 'importing',
    progress: number,
    title: string,
    detail?: string
  ) => {
    onProgress?.({ phase, progress, title, detail });
  };

  try {
    report(
      'starting',
      10,
      mode === 'pull'
        ? '开始从云端导入恢复数据...'
        : mode === 'push'
          ? '开始打包并上传至云端...'
          : '开始云端双向同步...',
      `通道：${provider === 'webdav' ? 'WebDAV' : 'S3 / MinIO'}`
    );

    if (config.e2eeEnabled && (!config.e2eePassphrase || config.e2eePassphrase.length < 4)) {
      throw new Error('已开启端到端加密，请先设置至少 4 位的加密密钥');
    }

    const pullRemote = () => (provider === 'webdav' ? pullWebDAV(config) : pullS3(config));
    const pushRemote = (text: string) =>
      provider === 'webdav' ? pushWebDAV(config, text) : pushS3(config, text);

    const serializeBundle = async (
      pList: Patient[],
      vList: VisitRecord[],
      fList: FormulaTemplate[],
      tList: TombstoneRecord[]
    ): Promise<string> => {
      const cleanVisits = vList.map(normalizeVisitRecord).map(toCleanExportVisit);
      const cleanFormulas = fList.map((f, idx) => normalizeFormulaTemplate(f, idx));
      const bundle: SerializedSyncBundlePayload = {
        schema: 'muyuan-sync-v2',
        exportedAt: Date.now(),
        deviceId: config.deviceId || 'local',
        patients: pList,
        visits: cleanVisits,
        customFormulas: cleanFormulas,
        tombstones: tList,
      };
      const plainJson = JSON.stringify(bundle);
      return config.e2eeEnabled
        ? encryptBundleText(plainJson, config.e2eePassphrase)
        : plainJson;
    };

    const includeExportFormulas = config.syncExportCustomFormulas !== false;
    const includeImportFormulas = config.syncImportCustomFormulas !== false;

    let finalPatients = patients;
    let finalVisits = visits;
    let finalFormulas = customFormulas;
    let finalTombstones = tombstones;
    let changedLocal = false;
    let uploadedRemote = false;
    let message = '';
    let details = '';

    if (mode === 'push') {
      report('reading', 28, '正在创建本机保护快照...', '上传前自动保留一份本机快照防意外');
      await createLocalSnapshot('云端覆盖上传前备份', patients, visits, tombstones, customFormulas);
      const exportFormulas = includeExportFormulas ? customFormulas : [];
      const exportTombstones = includeExportFormulas
        ? tombstones
        : tombstones.filter((t) => t.entityType !== 'formula');
      report('parsing', 52, '正在比对云端图片 SHA-256 去重资产...', '跳过云端已存在的相同图片，仅增量上传缺失图片');
      let assetSyncStat = { uploaded: 0, skipped: 0 };
      try {
        assetSyncStat = await syncRemoteMediaAssets(config, visits, exportFormulas);
      } catch {
        // Non-fatal fallback: inline sync bundle still ensures full fidelity
      }
      report('parsing', 66, '正在序列化与加密数据包...', `共 ${patients.length} 位患者、${visits.length} 条医案、${exportFormulas.length} 首方剂`);
      const outText = await serializeBundle(patients, visits, exportFormulas, exportTombstones);
      report('importing', 86, '正在上传覆盖云端备份...', `正在写入 ${provider === 'webdav' ? 'WebDAV 目录' : 'S3 存储桶'}`);
      await pushRemote(outText);
      uploadedRemote = true;
      message = includeExportFormulas
        ? `已将本地 ${patients.length} 位患者、${visits.length} 条医案与 ${exportFormulas.length} 首方剂上传覆盖云端`
        : `已将本地 ${patients.length} 位患者、${visits.length} 条医案上传覆盖云端（未勾选备份自拟/导入方剂）`;
      const assetNote =
        assetSyncStat.uploaded + assetSyncStat.skipped > 0
          ? ` · 资产去重（新传${assetSyncStat.uploaded}/复用${assetSyncStat.skipped}）`
          : '';
      details = `${config.e2eeEnabled ? 'AES-256-GCM 端到端加密传输' : 'JSON 同步包'}${assetNote}`;
    } else if (mode === 'pull') {
      report('reading', 32, '正在连接云端并下载备份档案...', '正在读取远端文件与验证端到端加密口令');
      const remote = await pullRemote();
      if (!remote) {
        throw new Error('云端暂未找到任何同步备份文件，请先在原设备点击一次上传或双向同步');
      }
      report('parsing', 68, '云端档案解码成功，正在准备导入...', `远端含 ${remote.patients.length} 位患者、${remote.visits.length} 条医案`);
      await createLocalSnapshot('云端覆盖恢复前备份', patients, visits, tombstones, customFormulas);
      finalPatients = remote.patients;
      finalVisits = remote.visits;
      if (includeImportFormulas) {
        finalFormulas = remote.customFormulas || [];
        finalTombstones = remote.tombstones;
      } else {
        finalFormulas = customFormulas;
        finalTombstones = [
          ...remote.tombstones.filter((t) => t.entityType !== 'formula'),
          ...tombstones.filter((t) => t.entityType === 'formula'),
        ];
      }
      report('importing', 90, '正在写入本机数据库...', '即将完成拉取覆盖与界面刷新');
      changedLocal = true;
      message = includeImportFormulas
        ? `已从云端拉取恢复 ${remote.patients.length} 位患者、${remote.visits.length} 条医案与 ${finalFormulas.length} 首方剂`
        : `已从云端拉取恢复 ${remote.patients.length} 位患者与 ${remote.visits.length} 条医案（未勾选导入方剂，保留本机 ${finalFormulas.length} 首）`;
      details = `云端来源设备: ${remote.deviceId}`;
    } else {
      // Bidirectional smart merge (Hash-first content comparison + tombstone LWW)
      report('reading', 28, '正在连接并拉取云端档案...', '正在检查云端最新版本与内容哈希校验');
      const remote = await pullRemote();
      if (!remote) {
        const exportFormulas = includeExportFormulas ? customFormulas : [];
        const exportTombstones = includeExportFormulas
          ? tombstones
          : tombstones.filter((t) => t.entityType !== 'formula');
        report('parsing', 52, '正在检查并上传去重图片资产...', '仅上传云端尚未存储的 SHA-256 资产');
        let assetSyncStat = { uploaded: 0, skipped: 0 };
        try {
          assetSyncStat = await syncRemoteMediaAssets(config, visits, exportFormulas);
        } catch {
          // non-fatal
        }
        report('parsing', 66, '云端尚无历史档案，正在准备首次上传包...', '正在整理本地患者、医案与方剂');
        const outText = await serializeBundle(patients, visits, exportFormulas, exportTombstones);
        report('importing', 86, '正在上传初始化同步档案...', `正在写入 ${provider === 'webdav' ? 'WebDAV' : 'S3'}`);
        await pushRemote(outText);
        uploadedRemote = true;
        message = includeExportFormulas
          ? `云端初始化同步完成（已上传 ${patients.length} 位患者、${visits.length} 条医案、${exportFormulas.length} 首方剂）`
          : `云端初始化同步完成（已上传 ${patients.length} 位患者、${visits.length} 条医案，未勾选上传方剂）`;
        details =
          assetSyncStat.uploaded > 0
            ? `首次在云端建立同步档案（同步媒体 ${assetSyncStat.uploaded} 份）`
            : '首次在云端建立同步档案';
      } else {
        report('parsing', 56, '正在按内容哈希比对合并多端数据...', `云端 ${remote.patients.length} 位患者 · 本机 ${patients.length} 位患者`);
        const remoteFormulasList = (remote.customFormulas || []).map((f, idx) =>
          normalizeFormulaTemplate(f, idx)
        );
        const merged = mergeSyncDatasets(
          {
            patients,
            visits,
            customFormulas: includeImportFormulas || includeExportFormulas ? customFormulas : [],
            tombstones,
          },
          {
            patients: remote.patients,
            visits: remote.visits,
            customFormulas: remoteFormulasList,
            tombstones: remote.tombstones,
          }
        );

        const nextLocalFormulas = includeImportFormulas ? merged.customFormulas : customFormulas;
        const nextLocalTombstones = includeImportFormulas
          ? merged.tombstones
          : [
              ...merged.tombstones.filter((t) => t.entityType !== 'formula'),
              ...tombstones.filter((t) => t.entityType === 'formula'),
            ];

        const uploadFormulas = includeExportFormulas ? merged.customFormulas : remoteFormulasList;
        const uploadTombstones = includeExportFormulas
          ? merged.tombstones
          : merged.tombstones.filter(
              (t) =>
                t.entityType !== 'formula' ||
                remote.tombstones.some((rt) => rt.id === t.id)
            );

        const localFormulaIdsSig = customFormulas.map((x) => `${x.id}:${computeEntityContentSig(x)}`).sort().join('|');
        const nextFormulaIdsSig = nextLocalFormulas.map((x) => `${x.id}:${computeEntityContentSig(x)}`).sort().join('|');
        const localFormulaChanged = localFormulaIdsSig !== nextFormulaIdsSig;

        const nonFormulaLocalChanged =
          merged.patients.length !== patients.length ||
          merged.visits.length !== visits.length ||
          merged.patients.some((p) => {
            const lp = patients.find((x) => x.id === p.id);
            return !lp || computeEntityContentSig(lp) !== computeEntityContentSig(p);
          }) ||
          merged.visits.some((v) => {
            const lv = visits.find((x) => x.id === v.id);
            return !lv || computeEntityContentSig(lv) !== computeEntityContentSig(v);
          }) ||
          nextLocalTombstones.length !== tombstones.length;

        const effectiveChangedLocal = nonFormulaLocalChanged || localFormulaChanged;

        const remoteFp = JSON.stringify({
          p: remote.patients.map((x) => `${x.id}:${computeEntityContentSig(x)}`).sort(),
          v: remote.visits.map((x) => `${x.id}:${computeEntityContentSig(x)}`).sort(),
          f: remoteFormulasList.map((x) => `${x.id}:${computeEntityContentSig(x)}`).sort(),
          t: remote.tombstones.map((x) => `${x.id}:${x.deletedAt}`).sort(),
        });
        const uploadFp = JSON.stringify({
          p: merged.patients.map((x) => `${x.id}:${computeEntityContentSig(x)}`).sort(),
          v: merged.visits.map((x) => `${x.id}:${computeEntityContentSig(x)}`).sort(),
          f: uploadFormulas.map((x) => `${x.id}:${computeEntityContentSig(x)}`).sort(),
          t: uploadTombstones.map((x) => `${x.id}:${x.deletedAt}`).sort(),
        });
        const effectiveNeedsUpload = remoteFp !== uploadFp;

        if (effectiveChangedLocal) {
          report('importing', 74, '正在写入并合并本地最新数据...', '同步前已自动创建本机时光机快照');
          await createLocalSnapshot(
            '云端双向合并前自动快照',
            patients,
            visits,
            tombstones,
            customFormulas
          );
        }

        finalPatients = merged.patients;
        finalVisits = merged.visits;
        finalFormulas = nextLocalFormulas;
        finalTombstones = nextLocalTombstones;
        changedLocal = effectiveChangedLocal;

        let assetSyncStat = { uploaded: 0, skipped: 0 };
        if (effectiveNeedsUpload) {
          report('importing', 82, '正在按 SHA-256 校验云端缺失图片...', '命中相同哈希的图片将自动跳过上传');
          try {
            assetSyncStat = await syncRemoteMediaAssets(config, finalVisits, uploadFormulas);
          } catch {
            // non-fatal
          }
          report('importing', 90, '正在回写合并后的数据至云端...', '同步最新变更确保多端一致');
          const outText = await serializeBundle(
            finalPatients,
            finalVisits,
            uploadFormulas,
            uploadTombstones
          );
          await pushRemote(outText);
          uploadedRemote = true;
        }

        const extraHint =
          !includeExportFormulas && !includeImportFormulas
            ? '（未勾选同步方剂）'
            : !includeExportFormulas
              ? '（仅拉取/未勾选上传方剂）'
              : !includeImportFormulas
                ? '（已保留本机方剂，未从云端导入方剂）'
                : '';

        const assetNote =
          assetSyncStat.uploaded + assetSyncStat.skipped > 0
            ? ` · 资产去重（新传${assetSyncStat.uploaded}/跳过${assetSyncStat.skipped}）`
            : '';

        message = `双向同步完成：${merged.summaryText}${extraHint}`;
        details = `${uploadedRemote ? '已更新云端档案' : '云端已是最新'}${
          config.e2eeEnabled ? ' · AES-256-GCM 加密' : ''
        }${assetNote}`;
      }
    }

    const syncHash = await sha256Hex(
      JSON.stringify({
        p: finalPatients.length,
        v: finalVisits.length,
        f: finalFormulas.length,
        t: finalTombstones.length,
      })
    );

    const updatedConfig: CloudSyncConfig = {
      ...config,
      enabled: true,
      lastSyncAt: Date.now(),
      lastSyncHash: syncHash,
    };
    await saveCloudSyncConfig(updatedConfig);

    const logEntry: SyncLogEntry = {
      id: `log-${Date.now()}`,
      timestamp: Date.now(),
      provider,
      action: mode,
      status: 'success',
      message,
      details,
    };
    await appendSyncLog(logEntry);

    return {
      success: true,
      patients: finalPatients,
      visits: finalVisits,
      customFormulas: finalFormulas,
      tombstones: finalTombstones,
      changedLocal,
      uploadedRemote,
      message,
      details,
      updatedConfig,
      logEntry,
    };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : '云端同步失败，请检查网络与服务器设置';
    const logEntry: SyncLogEntry = {
      id: `log-${Date.now()}`,
      timestamp: Date.now(),
      provider,
      action: mode,
      status: 'error',
      message: errMsg,
    };
    await appendSyncLog(logEntry);
    return {
      success: false,
      patients,
      visits,
      customFormulas,
      tombstones,
      changedLocal: false,
      uploadedRemote: false,
      message: errMsg,
      details: '',
      updatedConfig: config,
      logEntry,
    };
  }
};
