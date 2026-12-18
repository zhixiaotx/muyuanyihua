import { Patient, VisitRecord, FormulaTemplate } from './types';
import classicFormulasData from './data/classicFormulas.json';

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

const EXTRA_CLINICAL_FORMULAS: FormulaTemplate[] = [
  {
    id: 'f-1',
    category: '解表剂',
    name: '桂枝汤',
    source: '《伤寒论》',
    composition: [
      { name: '桂枝', dosage: '9g' },
      { name: '芍药', dosage: '9g' },
      { name: '炙甘草', dosage: '6g' },
      { name: '生姜', dosage: '9g' },
      { name: '大枣', dosage: '12枚' }
    ],
    indication: '外感风寒表虚证。头痛发热，汗出恶风，鼻鸣干呕，苔白不渴，脉浮缓或浮弱。',
    usage: '以水七升，微火煮取三升，去滓，适寒温，服一升。',
    contraindication: '表实无汗、温病初起或外邪内传里热者忌用。'
  },
  {
    id: 'f-2',
    category: '解表剂',
    name: '麻黄汤',
    source: '《伤寒论》',
    composition: [
      { name: '麻黄', dosage: '9g' },
      { name: '桂枝', dosage: '6g' },
      { name: '炙甘草', dosage: '3g' },
      { name: '杏仁', dosage: '10g' }
    ],
    indication: '外感风寒表实证。恶寒重，发热轻，无汗，头痛，身痛，腰痛，骨节疼痛，鼻塞，流清涕，咳嗽，气喘，舌苔薄白，脉浮紧。',
    usage: '以水九升，先煮麻黄，减二升，去上沫，内诸药，煮取二升半，去滓，温服八合，覆，取微似汗。',
    contraindication: '表虚自汗、疮家、淋家、衄家及阴虚阳亢者忌用。'
  },
  {
    id: 'f-3',
    category: '解表剂',
    name: '小柴胡汤',
    source: '《伤寒论》',
    composition: [
      { name: '柴胡', dosage: '12g' },
      { name: '黄芩', dosage: '9g' },
      { name: '人参', dosage: '9g' },
      { name: '半夏', dosage: '9g' },
      { name: '炙甘草', dosage: '6g' },
      { name: '生姜', dosage: '9g' },
      { name: '大枣', dosage: '4枚' }
    ],
    indication: '少阳证。往来寒热，胸胁苦满，默默不欲饮食，心烦喜呕，口苦咽干，目眩，脉弦。',
    usage: '以水一斗二升，煮取六升，去滓，再煎取三升，温服一升，日三服。',
    contraindication: '若表未解而数下之，或热入血室、阳明腑实证未清者慎用。'
  },
  {
    id: 'f-4',
    category: '解表剂',
    name: '大柴胡汤',
    source: '《伤寒论》',
    composition: [
      { name: '柴胡', dosage: '15g' },
      { name: '黄芩', dosage: '9g' },
      { name: '芍药', dosage: '9g' },
      { name: '半夏', dosage: '9g' },
      { name: '生姜', dosage: '15g' },
      { name: '枳实', dosage: '12g' },
      { name: '大黄', dosage: '6g' },
      { name: '大枣', dosage: '4枚' }
    ],
    indication: '少阳阳明合病。往来寒热，胸胁苦满，呕不止，郁郁微烦，心下痞硬或满痛，大便不解或协热下利，舌苔黄，脉弦数有力。',
    usage: '以水一斗二升，煮取六升，去滓再煎，温服一升，日三服。',
    contraindication: '脾胃虚寒、无里实热结者忌用。'
  },
  {
    id: 'f-5',
    category: '解表剂',
    name: '葛根汤',
    source: '《伤寒论》',
    composition: [
      { name: '葛根', dosage: '12g' },
      { name: '麻黄', dosage: '9g' },
      { name: '桂枝', dosage: '6g' },
      { name: '生姜', dosage: '9g' },
      { name: '炙甘草', dosage: '6g' },
      { name: '芍药', dosage: '6g' },
      { name: '大枣', dosage: '12枚' }
    ],
    indication: '外感风寒表实证，兼经气不舒。恶寒重，发热轻，无汗，头痛，身痛，项背拘急不舒，脉浮紧。',
    usage: '以水一斗，先煮麻黄、葛根，减二升，去白沫，内诸药，煮取三升，去滓，温服一升。',
    contraindication: '表虚汗出、阴虚津亏者忌用。'
  },
  {
    id: 'f-6',
    category: '清热剂',
    name: '白虎汤',
    source: '《伤寒论》',
    composition: [
      { name: '知母', dosage: '18g' },
      { name: '石膏', dosage: '30g', note: '先煎' },
      { name: '炙甘草', dosage: '6g' },
      { name: '粳米', dosage: '18g' }
    ],
    indication: '阳明气分热盛证。壮热面赤，烦渴引饮，汗出恶热，脉洪大有力。',
    usage: '以水一斗，煮米熟，汤成去滓。温服一升，日三服。',
    contraindication: '脉沉细无力、真寒假热或脾胃虚寒泄泻者忌用。'
  },
  {
    id: 'f-7',
    category: '清热剂',
    name: '竹叶石膏汤',
    source: '《伤寒论》',
    composition: [
      { name: '竹叶', dosage: '12g' },
      { name: '石膏', dosage: '30g', note: '先煎' },
      { name: '麦门冬', dosage: '18g' },
      { name: '半夏', dosage: '9g' },
      { name: '人参', dosage: '6g' },
      { name: '炙甘草', dosage: '6g' },
      { name: '粳米', dosage: '18g' }
    ],
    indication: '伤寒、温病、暑病之后余热未清，气津两伤证。身热多汗，心胸烦闷，气逆欲呕，口干喜饮，舌红苔少，脉虚数。',
    usage: '以水一斗，煮取六升，去滓；内粳米，煮米熟，温服一升，日三服。',
    contraindication: '邪热未退而内有实积闭阻者慎用。'
  },
  {
    id: 'f-8',
    category: '泻下剂',
    name: '大承气汤',
    source: '《伤寒论》',
    composition: [
      { name: '大黄', dosage: '12g', note: '后下' },
      { name: '芒硝', dosage: '9g', note: '冲服' },
      { name: '厚朴', dosage: '24g' },
      { name: '枳实', dosage: '12g' }
    ],
    indication: '阳明腑实证。大便不通，频转矢气，脘腹痞满，腹痛拒按，潮热谵语，舌苔黄燥起刺，脉沉实。',
    usage: '以水一斗，先煮厚朴、枳实，取五升，内大黄，煮取二升，去滓；内芒硝，微火一两沸，分温再服。',
    contraindication: '脾胃虚寒、年老体弱、孕妇及无里实热结者禁用。'
  },
  {
    id: 'f-9',
    category: '泻下剂',
    name: '小承气汤',
    source: '《伤寒论》',
    composition: [
      { name: '大黄', dosage: '12g' },
      { name: '厚朴', dosage: '6g' },
      { name: '枳实', dosage: '9g' }
    ],
    indication: '阳明腑实证轻证。大便秘结，胸腹痞满，潮热，谵语，舌苔黄，脉滑数。',
    usage: '以水四升，煮取一升二合，去滓，分温二服。',
    contraindication: '气虚便秘、津枯便秘及孕妇慎用。'
  },
  {
    id: 'f-10',
    category: '泻下剂',
    name: '调胃承气汤',
    source: '《伤寒论》',
    composition: [
      { name: '大黄', dosage: '12g' },
      { name: '芒硝', dosage: '9g', note: '冲服' },
      { name: '炙甘草', dosage: '6g' }
    ],
    indication: '阳明病胃肠燥热证。蒸蒸发热，口渴，心烦，谵语，大便硬，舌苔黄，脉滑数。',
    usage: '以水三升，煮取一升，去滓，内芒硝，更上火微煮令沸，少少温服。',
    contraindication: '中焦虚寒、大便溏薄者忌用。'
  },
  {
    id: 'f-11',
    category: '补益剂',
    name: '四君子汤',
    source: '《太平惠民和剂局方》',
    composition: [
      { name: '人参', dosage: '10g' },
      { name: '白术', dosage: '10g' },
      { name: '茯苓', dosage: '10g' },
      { name: '炙甘草', dosage: '6g' }
    ],
    indication: '脾胃气虚证。面色萎黄，语声低微，气短乏力，食少便溏，舌淡苔白，脉虚弱。',
    usage: '水煎服，每日一剂。',
    contraindication: '湿热内盛、气滞腹满或阴虚内热者忌用。'
  },
  {
    id: 'f-12',
    category: '补益剂',
    name: '六味地黄丸',
    source: '《小儿药证直诀》',
    composition: [
      { name: '熟地黄', dosage: '24g' },
      { name: '山茱萸', dosage: '12g' },
      { name: '山药', dosage: '12g' },
      { name: '泽泻', dosage: '9g' },
      { name: '牡丹皮', dosage: '9g' },
      { name: '茯苓', dosage: '9g' }
    ],
    indication: '肝肾阴虚证。腰膝酸软，头晕目眩，耳鸣耳聋，盗汗遗精，消渴，舌红少苔，脉细数。',
    usage: '水煎服或蜜丸。',
    contraindication: '脾虚湿盛、纳呆便溏或外感风寒湿邪者慎用。'
  },
  {
    id: 'f-13',
    category: '理气剂',
    name: '瓜蒌薤白半夏汤',
    source: '《金匮要略》',
    composition: [
      { name: '瓜蒌', dosage: '15g' },
      { name: '薤白', dosage: '12g' },
      { name: '半夏', dosage: '10g' },
      { name: '白酒', dosage: '30ml' }
    ],
    indication: '胸阳不足，痰浊中阻证。胸满而痛，甚或胸痛彻背，喘息咳唾，短气，苔白腻，脉沉弦。',
    usage: '以水四升，同煮取二升，分温再服。',
    contraindication: '阴虚火旺、血瘀无痰湿阻滞者忌用。'
  },
  {
    id: 'f-14',
    category: '温里剂',
    name: '理中丸',
    source: '《伤寒论》',
    composition: [
      { name: '人参', dosage: '10g' },
      { name: '干姜', dosage: '10g' },
      { name: '白术', dosage: '10g' },
      { name: '炙甘草', dosage: '10g' }
    ],
    indication: '脾胃虚寒证。大便泄泻，腹痛绵绵，手足不温，口不渴，苔白滑，脉沉迟或细。',
    usage: '水煎服或蜜丸。',
    contraindication: '湿热积滞、食滞内阻或阴虚内热者忌用。'
  },
  {
    id: 'f-15',
    category: '祛痰剂',
    name: '二陈汤',
    source: '《太平惠民和剂局方》',
    composition: [
      { name: '半夏', dosage: '12g' },
      { name: '陈皮', dosage: '12g' },
      { name: '茯苓', dosage: '10g' },
      { name: '炙甘草', dosage: '6g' },
      { name: '生姜', dosage: '3片' }
    ],
    indication: '湿痰证。咳嗽痰多，色白易咯，胸膈痞满，恶心呕吐，头眩心悸，苔白腻，脉滑。',
    usage: '水煎服。',
    contraindication: '燥痰、热痰及阴虚燥咳者不宜使用。'
  },
  {
    id: 'f-16',
    category: '安神剂',
    name: '酸枣仁汤',
    source: '《金匮要略》',
    composition: [
      { name: '酸枣仁', dosage: '15g', note: '炒，捣碎' },
      { name: '甘草', dosage: '6g' },
      { name: '知母', dosage: '12g' },
      { name: '茯苓', dosage: '12g' },
      { name: '川芎', dosage: '10g' }
    ],
    indication: '肝血不足，虚烦失眠证。虚烦不眠，心悸不安，头目眩晕，咽干口燥，舌红苔薄，脉弦细。',
    usage: '以水八升，煮酸枣仁得六升，纳诸药，煮取三升，分温三服。',
    contraindication: '邪实内扰、痰热扰心或外感发热者慎用。'
  },
  {
    id: 'f-17',
    category: '固涩剂',
    name: '金锁固精丸',
    source: '《医方集解》',
    composition: [
      { name: '沙苑子', dosage: '15g' },
      { name: '芡实', dosage: '15g' },
      { name: '莲须', dosage: '12g' },
      { name: '龙骨', dosage: '15g', note: '先煎' },
      { name: '牡蛎', dosage: '15g', note: '先煎' }
    ],
    indication: '肾虚滑精证。遗精滑泄，神疲乏力，腰膝酸软，耳鸣，舌淡苔白，脉细。',
    usage: '研末水泛为丸，淡盐汤送下。',
    contraindication: '下焦湿热、相火炽盛或实热闭证者忌用。'
  },
  {
    id: 'f-18',
    category: '祛暑剂',
    name: '香薷散',
    source: '《太平惠民和剂局方》',
    composition: [
      { name: '香薷', dosage: '15g' },
      { name: '厚朴', dosage: '10g', note: '姜炙' },
      { name: '白扁豆', dosage: '12g' }
    ],
    indication: '阴暑证。夏月感寒饮冷，恶寒发热，头痛身重，胸闷腹痛，恶心吐泻，苔白腻。',
    usage: '水煎服。',
    contraindication: '伤暑大汗出、气阴两伤或阳暑中热者不宜。'
  }
];

const CLASSIC_FORMULAS = classicFormulasData as FormulaTemplate[];
const classicNames = new Set(CLASSIC_FORMULAS.map((f) => f.name));

export const COMMON_FORMULAS: FormulaTemplate[] = [
  ...CLASSIC_FORMULAS,
  ...EXTRA_CLINICAL_FORMULAS.filter((f) => !classicNames.has(f.name)),
];

