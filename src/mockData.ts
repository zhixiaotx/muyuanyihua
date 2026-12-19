import { Patient, VisitRecord, FormulaTemplate } from './types';
import classicFormulasData from './data/classicFormulas.json';

export const INITIAL_PATIENTS: Patient[] = [
  {
    id: 'p-1',
    name: '林清远',
    gender: '男',
    age: 46,
    phone: '13800138001',
    pinyin: 'linqingyuan',
    firstVisitDate: '2026-11-18',
    tags: ['胃痞', '脾胃虚弱', '失眠'],
    allergies: '无药物过敏史',
    address: '上海市徐汇区漕溪北路（示例）'
  },
  {
    id: 'p-2',
    name: '周明轩',
    gender: '男',
    age: 58,
    phone: '13911223344',
    pinyin: 'zhoumingxuan',
    firstVisitDate: '2026-10-22',
    tags: ['胸痹', '气阴两虚', '心悸'],
    allergies: '青霉素过敏',
  },
  {
    id: 'p-3',
    name: '陈舒宁',
    gender: '女',
    age: 42,
    phone: '13655443322',
    pinyin: 'chenshuning',
    firstVisitDate: '2026-11-05',
    tags: ['少阳证', '口苦胁胀', '外感'],
  },
  {
    id: 'p-4',
    name: '苏婉晴',
    gender: '女',
    age: 35,
    phone: '13788990011',
    pinyin: 'suwanqing',
    firstVisitDate: '2026-11-27',
    tags: ['痛经', '宫寒', '血瘀'],
  },
  {
    id: 'p-5',
    name: '顾长风',
    gender: '男',
    age: 54,
    phone: '13522334455',
    pinyin: 'guchangfeng',
    firstVisitDate: '2026-11-12',
    tags: ['腰痛', '肾虚', '气滞血瘀'],
  },
  {
    id: 'p-6',
    name: '沈静怡',
    gender: '女',
    age: 65,
    phone: '13366778899',
    pinyin: 'shenjingyi',
    firstVisitDate: '2026-12-01',
    tags: ['眩晕', '痰浊上蒙'],
  }
];

export const INITIAL_VISITS: VisitRecord[] = [
  {
    id: 'v-1',
    patientId: 'p-1',
    patientName: '林清远',
    date: '2026-11-18 09:20',
    visitType: '初诊',
    wangZhen: { complexion: '', spirit: '', tongueBody: '', tongueCoat: '' },
    wenZhen: { voice: '', breath: '' },
    wenZhenInquiry: {
      chiefComplaint: '',
      presentIllness:
        '胃脘痞满堵闷两月余，进食后加重，偶见反酸嗳气、心下嘈杂，大便偏溏、日行2~3次，伴神疲乏力。\n舌淡红、苔薄黄腻，脉弦滑。\n辨证：中焦脾胃虚弱，寒热错杂，气机升降失司。',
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
    customContent:
      '半夏泻心汤化裁（7剂）\n法半夏 12g，黄芩 9g，黄连 4g，干姜 6g，党参 12g，炒白术 12g，焦山楂 10g，大枣 4枚，炙甘草 6g\n用法：每日1剂，饭后温服。',
    advice: '三餐定时定量、细嚼慢咽，忌冰饮及油炸食物；外院胃镜报告下次复诊记得带来核对。',
    images: [],
    sectionImages: { exam: [], prescription: [] },
  },
  {
    id: 'v-2',
    patientId: 'p-1',
    patientName: '林清远',
    date: '2026-12-12 10:30',
    visitType: '复诊',
    wangZhen: { complexion: '', spirit: '', tongueBody: '', tongueCoat: '' },
    wenZhen: { voice: '', breath: '' },
    wenZhenInquiry: {
      chiefComplaint: '',
      presentIllness:
        '服前药7剂后，胃脘痞满及反酸嗳气明显减轻，食欲渐增，大便由溏转成形（日1次）。现仍觉午后略乏力，夜间入睡尚可但多梦易醒。\n舌淡红、苔薄白略腻，脉弦细缓。\n辨证：中焦脾虚气机已畅，心脾两虚余象未尽。',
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
    customContent:
      '香砂六君子汤合酸枣仁汤化裁（7剂）\n党参 15g，炒白术 12g，茯苓 15g，法半夏 9g，陈皮 9g，木香 6g（后下），砂仁 6g（后下），炒酸枣仁 18g（捣），炙甘草 6g\n用法：每日1剂，水煎400ml，分早晚饭后温服。',
    advice: '忌生冷、辛辣及浓茶咖啡；晚餐不宜过饱，睡前1小时少看手机。若大便复溏或胃胀加重及时复诊，暂定7剂后随访。',
    images: [],
    sectionImages: { exam: [], prescription: [] },
  },
  {
    id: 'v-3',
    patientId: 'p-2',
    patientName: '周明轩',
    date: '2026-12-12 14:15',
    visitType: '复诊',
    wangZhen: { complexion: '', spirit: '', tongueBody: '', tongueCoat: '' },
    wenZhen: { voice: '', breath: '' },
    wenZhenInquiry: {
      chiefComplaint: '',
      presentIllness:
        '反复胸闷、气短2月余，劳累后加重，伴心悸乏力、夜寐多梦；近3天天气转凉后发作略频。既往有青霉素过敏史。\n面色少华，舌质淡暗、苔薄白微腻，舌下络脉轻度曲张，脉沉细而结代。\n辨证：气阴两虚兼心脉瘀阻。',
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
    customContent:
      '瓜蒌薤白半夏汤合生脉散加减（7剂）\n瓜蒌 15g，薤白 12g，清半夏 10g，太子参 20g，麦冬 15g，五味子 6g，丹参 15g，当归 12g，郁金 10g，炙甘草 6g\n用法：每日1剂，水煎400ml，分早晚两次温服。',
    advice: '忌生冷油腻及情绪激动，避免剧烈运动与受寒；常规降压护心西药不可擅自停服。若出现持续胸痛或大汗淋漓，立即急诊就医。',
    images: [],
    sectionImages: { exam: [], prescription: [] },
  },
  {
    id: 'v-4',
    patientId: 'p-3',
    patientName: '陈舒宁',
    date: '2026-12-10 15:40',
    visitType: '初诊',
    wangZhen: { complexion: '', spirit: '', tongueBody: '', tongueCoat: '' },
    wenZhen: { voice: '', breath: '' },
    wenZhenInquiry: {
      chiefComplaint: '',
      presentIllness:
        '发热微恶寒3日，伴右侧胁肋隐胀、口苦咽干、纳谷不馨，颈项及肩背轻微酸紧。\n舌淡红、苔薄白微黄，脉浮弦。\n辨证：太阳少阳并病，营卫不和，枢机不利。',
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
    customContent:
      '柴胡桂枝汤加减（5剂）\n柴胡 12g，黄芩 9g，法半夏 9g，党参 9g，桂枝 9g，白芍 9g，生姜 3片，大枣 4枚，炙甘草 6g\n用法：每日1剂，分早晚两次温服；服后可饮热稀粥助微汗。',
    advice: '注意避风寒、多饮温水，期间清淡饮食，忌生冷瓜果及海鲜发物。若高热不退及时复诊。',
    images: [],
    sectionImages: { exam: [], prescription: [] },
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

