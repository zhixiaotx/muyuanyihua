export interface Herb {
  name: string;
  dosage: string; // e.g. "10g"
  note?: string; // e.g. "先煎", "包煎"
}

export interface VisitRecord {
  id: string;
  patientId: string;
  patientName: string;
  date: string; // YYYY-MM-DD HH:mm
  visitType: '初诊' | '复诊';
  
  // 四诊合参
  wangZhen: { // 望诊
    complexion: string; // 面色
    spirit: string;      // 神态
    tongueBody: string;  // 舌质 (e.g. 淡红、胖大)
    tongueCoat: string;  // 舌苔 (e.g. 白腻、薄黄)
    sublingual?: string; // 舌下络脉
    other?: string;
    customNote?: string; // 自定义望诊补充
  };
  wenZhen: { // 闻诊
    voice: string;   // 语音
    breath: string;  // 呼吸
    odor?: string;   // 气味
    customNote?: string; // 自定义闻诊补充
  };
  wenZhenInquiry: { // 问诊
    chiefComplaint: string; // 主诉
    presentIllness: string; // 现病史
    coldHeat: string;       // 寒热 (畏寒、发热等)
    sweat: string;          // 汗出
    headBody: string;       // 头身四肢
    dietDigest: string;     // 饮食口味
    sleep: string;          // 睡眠
    stoolsUrine: string;    // 二便
    women?: string;         // 妇科/其他
    customNote?: string;    // 自定义问诊补充
  };
  qieZhen: { // 切诊
    pulse: string;      // 脉象 (弦, 滑, 沉, 迟, 数等)
    abdomen?: string;   // 腹诊
    meridian?: string;  // 经络压痛
    customNote?: string; // 自定义切诊补充
  };

  // 辨证论治
  diagnosis: string;     // 中医诊断 (e.g. 胸痹心痛)
  syndrome: string;      // 证候 (e.g. 气阴两虚、痰浊瘀血闭阻证)
  pathogenesis: string;  // 病机分析

  // 处方
  formulaName: string;   // 方剂名称 (e.g. 瓜蒌薤白半夏汤合生脉散加减)
  herbs: Herb[];         // 药味列表
  dosesCount: number;    // 剂数 (e.g. 7)
  usage: string;         // 煎服法 (e.g. 水煎服，每日一剂，早晚温服)
  advice: string;        // 医嘱与生活起居

  images?: string[];     // 本地存储的诊疗图片（舌苔、脉诊、病历照片等Base64）
  sectionImages?: {      // 分区存储的图片（用于编辑时精确回显到对应区域）
    exam?: string[];
    diagnosis?: string[];
    prescription?: string[];
  };
  customContent?: string; // 医生自定义自由补充内容/备注
  doctorNote?: string;   // 医生私密备注
  createdAt?: number;    // 创建时间戳（ms）
  updatedAt?: number;    // 最后更新时间戳（ms，用于云端多端合并）
}

export interface Patient {
  id: string;
  name: string;
  gender: '男' | '女';
  age: number;
  phone: string;
  pinyin: string;        // 拼音简写方便快速检索，如 "fujingsong" -> "fjs"
  firstVisitDate: string;// 首次建档日期
  tags: string[];        // 标签 e.g. "高血压", "脾胃虚弱"
  allergies?: string;    // 过敏史
  address?: string;
  createdAt?: number;    // 创建时间戳（ms）
  updatedAt?: number;    // 最后更新时间戳（ms，用于云端多端合并）
}

export interface FormulaTemplate {
  id: string;
  category: string; // e.g. "解表剂", "补益剂", "化痰止咳"
  name: string;
  source: string;   // e.g. 《伤寒论》
  composition: Herb[];
  rawDosage?: string; // 仲景原方剂量文本
  modernDosage?: string; // 现代临床参考折算剂量文本
  indication: string; // 主治 / 功能适应症 / 方歌
  usage?: string;     // 用法 / 煎服法
  contraindication?: string; // 禁忌
  originalText?: string; // 经典原文条文
  images?: string[];     // 自拟方/导入方剂附带的图片（Base64 Data URL）
  isCustom?: boolean;    // 是否为用户导入/自拟方剂（区别于内置经典方）
  createdAt?: number;    // 创建时间戳（ms）
  updatedAt?: number;    // 最后更新时间戳（ms，用于云端多端合并）
}

// ==================== 存储引擎与云端同步模型（参考 Moodiary 架构） ====================

export interface TombstoneRecord {
  id: string;            // 格式: "patient:<id>" | "visit:<id>" | "formula:<id>"
  entityId: string;
  entityType: 'patient' | 'visit' | 'formula';
  deletedAt: number;     // 删除时间戳（ms）
}

export interface LocalSnapshot {
  id: string;
  createdAt: number;
  reason: string;
  patientCount: number;
  visitCount: number;
  imageCount: number;
  formulaCount?: number;
  sizeBytes: number;
  payloadJson: string;
}

export type SyncProvider = 'webdav' | 's3';

export interface WebDAVConfig {
  url: string;           // 如 https://dav.jianguoyun.com/dav/
  username: string;
  password: string;
  remotePath: string;    // 如 /muyuan-ehr
  corsProxyUrl?: string; // 仅 Web 浏览器遇到跨域时可选填写
}

export interface S3Config {
  endpoint: string;      // 如 https://s3.us-east-1.amazonaws.com 或 MinIO/R2 地址
  region: string;        // 如 auto / us-east-1 / oss-cn-hangzhou
  bucket: string;
  prefix: string;        // 如 muyuan-ehr
  accessKeyId: string;
  secretAccessKey: string;
  forcePathStyle: boolean;
  corsProxyUrl?: string;
}

export interface CloudSyncConfig {
  enabled: boolean;
  provider: SyncProvider;
  autoSyncOnLaunch: boolean;
  autoSyncOnSave: boolean;
  syncExportCustomFormulas?: boolean;
  syncImportCustomFormulas?: boolean;
  e2eeEnabled: boolean;
  e2eePassphrase: string;
  webdav: WebDAVConfig;
  s3: S3Config;
  lastSyncAt?: number;
  lastSyncHash?: string;
  deviceId?: string;
}

export interface SyncLogEntry {
  id: string;
  timestamp: number;
  provider: SyncProvider;
  action: 'bidirectional' | 'push' | 'pull' | 'test';
  status: 'success' | 'error';
  message: string;
  details?: string;
}

export interface SyncStatusState {
  state: 'idle' | 'syncing' | 'success' | 'error';
  lastSyncAt?: number;
  message?: string;
}

