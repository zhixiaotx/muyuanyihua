export interface MiniPatient {
  id: string;
  name: string;
  gender: '男' | '女' | '未知';
  age: number;
  phone?: string;
  tags?: string[];
  allergy?: string;
  createdAt: number;
  updatedAt: number;
}

export interface MiniVisit {
  id: string;
  patientId: string;
  patientName: string;
  visitType: '初诊' | '复诊';
  date: string;
  diagnosisText: string;
  prescriptionText: string;
  advice: string;
  /** 图片 SHA-256 资产哈希或本地路径（避免将大图 Base64 直接写入索引库） */
  imageHashes: string[];
  createdAt: number;
  updatedAt: number;
}

export interface MiniFormula {
  id: string;
  name: string;
  category: string;
  composition: string;
  indications: string;
  source?: string;
  isCustom?: boolean;
  imageHashes?: string[];
  updatedAt: number;
}

export interface MiniBundle {
  schemaVersion: number;
  exportedAt: number;
  platform: string;
  patients: MiniPatient[];
  visits: MiniVisit[];
  customFormulas: MiniFormula[];
}
