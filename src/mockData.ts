import { Patient, VisitRecord, FormulaTemplate } from './types';

export const INITIAL_PATIENTS: Patient[] = [
  {
    id: 'p-1',
    name: '符琼松',
    gender: '男',
    age: 63,
    phone: '13800138001',
    pinyin: 'fujingsong',
    firstVisitDate: '2025-11-12',
    tags: ['胸痹', '气阴两虚', '心悸'],
    allergies: '无药物过敏史',
    address: '北京市朝阳区望京街道'
  },
  {
    id: 'p-2',
    name: '文升帅',
    gender: '男',
    age: 52,
    phone: '13911223344',
    pinyin: 'wenshengshuai',
    firstVisitDate: '2026-11-23',
    tags: ['脾胃虚弱', '失眠', '慢性胃炎'],
    allergies: '青霉素过敏',
  },
  {
    id: 'p-3',
    name: '赵会以',
    gender: '女',
    age: 45,
    phone: '13655443322',
    pinyin: 'zhaohuiyi',
    firstVisitDate: '2025-12-05',
    tags: ['更年期综合征', '潮热汗出'],
  },
  {
    id: 'p-4',
    name: '符小香',
    gender: '女',
    age: 38,
    phone: '13788990011',
    pinyin: 'fuxiaoxiang',
    firstVisitDate: '2025-11-27',
    tags: ['痛经', '宫寒', '血瘀'],
  },
  {
    id: 'p-5',
    name: '文永雄',
    gender: '男',
    age: 58,
    phone: '13522334455',
    pinyin: 'wenyongxiong',
    firstVisitDate: '2025-11-22',
    tags: ['腰痛', '肾虚', '气滞血瘀'],
  },
  {
    id: 'p-6',
    name: '黄槐春',
    gender: '女',
    age: 67,
    phone: '13366778899',
    pinyin: 'huanghuaichun',
    firstVisitDate: '2025-12-05',
    tags: ['眩晕', '痰浊上蒙', '高血压'],
  }
];

export const INITIAL_VISITS: VisitRecord[] = [
  {
    id: 'v-1',
    patientId: 'p-1',
    patientName: '符琼松',
    date: '2026-12-12 10:30',
    visitType: '复诊',
    wangZhen: {
      complexion: '面色少华，唇甲稍暗',
      spirit: '神情安和，精神尚可',
      tongueBody: '舌质红淡，苔薄白',
      tongueCoat: '苔薄白微腻',
      sublingual: '舌下络脉轻度青紫曲张'
    },
    wenZhen: {
      voice: '语声低微，气短懒言',
      breath: '呼吸稍促，劳累后加重',
    },
    wenZhenInquiry: {
      chiefComplaint: '反复胸闷、气短2月余，加重3天。',
      presentIllness: '患者两月前因劳累出现胸闷胸痛，动则尤甚，伴心悸气短，乏力。经服西药疗效不显，今转求中医诊治。',
      coldHeat: '畏寒肢冷，无发热',
      sweat: '活动后微汗出',
      headBody: '头晕目眩，腰酸膝软',
      dietDigest: '纳呆，食后腹胀，大便调',
      sleep: '夜寐安，多梦',
      stoolsUrine: '小便清长，夜尿1-2次'
    },
    qieZhen: {
      pulse: '脉沉细而结代，尺肤较凉',
      abdomen: '无明显压痛'
    },
    diagnosis: '胸痹心痛病',
    syndrome: '气阴两虚兼心脉瘀阻证',
    pathogenesis: '年高体衰，元气亏虚，心气不足，鼓动无力；气虚血行不畅，瘀血内阻，心脉失养，故见胸闷气短、心悸。',
    formulaName: '瓜蒌薤白半夏汤合生脉散加减',
    herbs: [
      { name: '瓜蒌', dosage: '15g' },
      { name: '薤白', dosage: '12g' },
      { name: '清半夏', dosage: '10g', note: '制' },
      { name: '太子参', dosage: '20g' },
      { name: '麦冬', dosage: '15g' },
      { name: '五味子', dosage: '6g' },
      { name: '丹参', dosage: '15g' },
      { name: '当归', dosage: '12g' },
      { name: '郁金', dosage: '10g' },
      { name: '炙甘草', dosage: '6g' }
    ],
    dosesCount: 7,
    usage: '每日一剂，水煎400ml，分早晚两次温服。',
    advice: '忌食生冷油腻辛辣，劳逸结合，保持情绪稳定，避免剧烈运动。'
  },
  {
    id: 'v-2',
    patientId: 'p-2',
    patientName: '文升帅',
    date: '2026-12-12 14:15',
    visitType: '复诊',
    wangZhen: {
      complexion: '面色微黄',
      spirit: '神情疲惫',
      tongueBody: '舌质淡红，边有齿痕',
      tongueCoat: '苔白腻'
    },
    wenZhen: {
      voice: '语声低怯',
      breath: '呼吸平稳'
    },
    wenZhenInquiry: {
      chiefComplaint: '胃脘胀痛、纳呆乏力1个月。',
      presentIllness: '平素工作压力大，饮食不规律，症见胃脘痞满，食后尤甚，泛酸嗳气。',
      coldHeat: '畏寒',
      sweat: '无自汗',
      headBody: '四肢困重',
      dietDigest: '纳差，食少纳呆，大便溏薄',
      sleep: '入睡困难，多梦易醒',
      stoolsUrine: '小便正常'
    },
    qieZhen: {
      pulse: '脉濡缓或沉细',
      abdomen: '胃脘部轻度压痛，无反跳痛'
    },
    diagnosis: '胃痞病',
    syndrome: '脾胃虚弱兼湿浊内阻证',
    pathogenesis: '劳倦内伤，脾胃气虚，运化无权，湿浊内生，阻滞中焦。',
    formulaName: '香砂六君子汤加减',
    herbs: [
      { name: '党参', dosage: '15g' },
      { name: '白术', dosage: '15g' },
      { name: '茯苓', dosage: '15g' },
      { name: '半夏', dosage: '10g' },
      { name: '陈皮', dosage: '10g' },
      { name: '木香', dosage: '6g', note: '后下' },
      { name: '砂仁', dosage: '6g', note: '后下' },
      { name: '炙甘草', dosage: '5g' }
    ],
    dosesCount: 7,
    usage: '水煎服，每日一剂。',
    advice: '三餐定时，细嚼慢咽，忌生冷及咖啡浓茶。'
  }
];

export const COMMON_FORMULAS: FormulaTemplate[] = [
  {
    id: 'f-1',
    category: '解表剂',
    name: '小柴胡汤',
    source: '《伤寒论》',
    composition: [
      { name: '柴胡', dosage: '12g' },
      { name: '黄芩', dosage: '9g' },
      { name: '人参', dosage: '9g' },
      { name: '半夏', dosage: '9g' },
      { name: '甘草', dosage: '6g' },
      { name: '生姜', dosage: '9g' },
      { name: '大枣', dosage: '4枚' }
    ],
    indication: '少阳证。往来寒热，胸胁苦满，默默不欲饮食，心烦喜呕。'
  },
  {
    id: 'f-2',
    category: '补益剂',
    name: '四君子汤',
    source: '《太平惠民和剂局方》',
    composition: [
      { name: '人参', dosage: '10g' },
      { name: '白术', dosage: '10g' },
      { name: '茯苓', dosage: '10g' },
      { name: '甘草', dosage: '6g' }
    ],
    indication: '脾胃气虚证。面色萎黄，语声低微，气短乏力，脉虚弱。'
  },
  {
    id: 'f-3',
    category: '理气剂',
    name: '瓜蒌薤白半夏汤',
    source: '《金匮要略》',
    composition: [
      { name: '瓜蒌', dosage: '15g' },
      { name: '薤白', dosage: '12g' },
      { name: '半夏', dosage: '10g' },
      { name: '白酒', dosage: '适量' }
    ],
    indication: '胸阳不足，痰浊中阻证。胸满而痛，喘息咳唾，短气，脉沉弦。'
  }
];
