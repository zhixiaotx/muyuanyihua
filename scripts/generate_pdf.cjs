const PDFDocument = require('pdfkit');
const fs = require('fs');
const path = require('path');

const fontPath = '/usr/share/fonts/truetype/arphic-gbsn00lp/gbsn00lp.ttf';

function createPdf(outputPath) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margins: { top: 40, bottom: 40, left: 45, right: 45 },
      info: {
        Title: '沐源医话操作手册说明书',
        Author: '沐源医话研发团队',
        Subject: '智能中医电子医案系统官方全平台操作指南与小白说明书',
        Keywords: '中医, 医案系统, 伤寒论, 金匮要略, 电子病历, 操作手册'
      }
    });

    const stream = fs.createWriteStream(outputPath);
    doc.pipe(stream);

    doc.font(fontPath);

    // Header styling
    doc.fontSize(22).fillColor('#065f46').text('沐源医话 - 智能中医电子医案系统', { align: 'center' });
    doc.moveDown(0.3);
    doc.fontSize(13).fillColor('#059669').text('全平台操作手册与小白使用说明书（保姆级教程）', { align: 'center' });
    doc.moveDown(0.6);

    // Subtitle & badge box
    doc.rect(45, doc.y, 505, 36).fillAndStroke('#ecfdf5', '#a7f3d0');
    const boxY = doc.y + 8;
    doc.fontSize(9.5).fillColor('#064e3b').text(
      '系统定位：专为中医师量身打造的极速检索与结构化医案系统。支持 Web 网页端、Windows 电脑端、Android 安卓端。',
      55, boxY, { width: 485, lineGap: 3 }
    );
    doc.y = boxY + 36;
    doc.moveDown(0.8);

    function sectionHeader(title) {
      doc.moveDown(0.5);
      const curY = doc.y;
      doc.rect(45, curY, 6, 18).fill('#065f46');
      doc.fontSize(13).fillColor('#065f46').text(`  ${title}`, 55, curY + 2);
      doc.moveDown(0.6);
    }

    function subHeader(title) {
      doc.fontSize(11).fillColor('#0f172a').text(title, { stroke: false });
      doc.moveDown(0.3);
    }

    function bodyText(text, options = {}) {
      doc.fontSize(9.5).fillColor('#334155').text(text, {
        lineGap: 3.5,
        ...options
      });
      doc.moveDown(0.4);
    }

    function bullet(title, content) {
      doc.fontSize(9.5).fillColor('#065f46').text(`• ${title}：`, { continued: true });
      doc.fillColor('#334155').text(content, { lineGap: 3 });
      doc.moveDown(0.25);
    }

    // 一、系统核心优势
    sectionHeader('一、系统简介与核心优势');
    bodyText('“沐源医话”专为解决传统纸质病历与通用笔记（微信记事、Word）查找繁琐、复诊无法对比、舌苔照片无法归档的临床痛点：');
    bullet('极速秒级检索', '输入患者姓名、拼音首字母（如“张仲景”输入“zzj”）、手机号或病症标签，毫秒级调出历次看诊档案。');
    bullet('极简三大板块图文录入', '表单精简为“患者与就诊信息”“诊疗记录+图片导入”“处方用药与医嘱文字+图片导入”三大板块，操作直观高效。');
    bullet('随手建档与全确认防误删', '看诊途中点“+ 添加患者”直接建档且草稿100%保留；删除患者、医案、图片或快照均弹出安全确认框。');
    bullet('262 首伤寒金匮经典方库', '去重清洗《伤寒论》《金匮要略》全量 257 首经方及临床常用方，手机/电脑端自适应折行筛选，一键填入处方。');
    bullet('八大格式与加密云同步', '支持 JSON、DOCX、DOC、XLSX、CSV、MD、TXT、HTML 按三大板块无损导入导出，并支持 WebDAV/S3 端到端加密同步。');

    // 二、全平台快速安装与使用
    sectionHeader('二、全平台快速安装与使用');
    subHeader('1. Web 网页端与 PWA 离线运行');
    bodyText('使用 Chrome、Edge、Safari 等现代浏览器打开系统网址。点击浏览器地址栏右侧“安装应用”或 iPhone Safari 底部分享中选择“添加到主屏幕”，即可生成带翡翠葫芦图标的独立桌面窗口，支持完全断网离线使用。');

    subHeader('2. Windows 电脑端（Win10 / Win11 / x32 & x64 便携版）');
    bodyText('前往 GitHub Releases 页面下载 Windows 便携包，解压后目录内自带应用图标与“启动沐源医话.bat”。双击即可在本地拉起服务，在诊室断网电脑中流畅使用，支持 Ctrl+P 一键打印 A4 医案。');

    subHeader('3. Android 安卓原生客户端（手机 / 平板）');
    bodyText('在 Releases 下载 APK 文件安装到安卓手机，桌面自动显示深绿金边葫芦图标。底部常驻五等分网格导航，单手拇指即可顺畅完成看诊开方。');

    // 三、日常临床看诊全流程指南
    sectionHeader('三、日常临床看诊全流程指南（三大板块）');
    bullet('患者检索与建档', '首页输入姓名、拼音首字母或手机号快速调档，或点击“新建患者”永久登记性别、年龄、电话、过敏史与住址。');
    bullet('板块一：患者与就诊信息', '看诊表单顶部选择或随手添加患者、设置就诊时间，点击“填入样例”可依次切换 3 组经方临床医案，一键切换初诊/复诊。');
    bullet('板块二：诊疗记录+图片导入', '自由输入四诊病情文字，下方导入或连拍“舌苔照片/患者面象/病情/医院化验单/检查报告图片”，点击可全屏放大。');
    bullet('板块三：处方用药与医嘱+图片', '快捷插入顶部十大经方或点击“全部经方库(262)”检索填入，并支持上传手写处方笺/药方拍照图片。');
    bullet('A4 医案打印与安全删除', '历史医案按三大板块清晰回溯（无多余前缀序号），支持电脑直接打印或手机“存为 PDF”；删除任意条目均会触发二次确认。');

    // 四、舌苔照片与检查单本地存储
    sectionHeader('四、舌苔照片与医院检查单本地存储（100% 隐私）');
    bodyText('所有舌苔照片、检查报告和手写处方笺均直接编码存入本地 IndexedDB 数据库中，绝不经过第三方外网服务器。拍摄或批量导入时，内置 Canvas 压缩管线自动等比压缩至 1400 像素（约 120-250KB），在清晰呈现舌苔细微裂纹的同时保证存储数千份医案依然流畅，点击缩略图随时全屏灯箱放大查看。');

    // 五、数据同步与 WebDAV 配置
    sectionHeader('五、数据同步全指南（坚果云 WebDAV 与本地时光机）');
    bodyText('为满足中医师在诊室电脑与出诊手机之间协同看诊，系统提供坚果云 WebDAV / S3 多端加密同步：');
    bullet('步骤 1', '登录坚果云官网 (jianguoyun.com)，点击右上角账号 -> 账户信息 -> 安全选项 -> 第三方应用管理。');
    bullet('步骤 2', '点击“添加应用”，输入应用名“沐源医话”，点击生成密码并复制专门生成的 16 位专属密码。');
    bullet('步骤 3', '打开沐源医话，点击右上角“云同步”，协议选 WebDAV，服务器地址填 https://dav.jianguoyun.com/dav/。');
    bullet('步骤 4', '登录账号填坚果云邮箱，应用密码填复制的 16 位密码（切勿填网页登录密码！），远端路径填 /沐源医话备份/。');
    bullet('步骤 5', '自行设置一个端到端加密密码，勾选“开启端到端加密”，点击“立即双向同步”即可同步纯净三大板块图文数据。');
    bodyText('系统内置 15 份本机时光机快照与 Tombstone 删除墓碑机制，既能防止误删一键回滚，又能彻底避免已删患者被重新拉回的“幽灵复活”现象。');

    // 六、八大格式含图双向导入导出说明
    sectionHeader('六、八大格式按三大板块双向导入导出说明（纯净无序号前缀）');
    bodyText('在“多端备份”、单患者导出及云端/本地同步中，支持 JSON、DOCX、DOC、XLSX、CSV、MD、TXT、HTML 八大格式双向导出与导入，均严格输出三大板块且不添加 1.、2.、3. 前缀序号与空白默认模板套话：');
    bullet('JSON', '全量数据备份与换机迁移，完整保留三大板块文字与 sectionImages 分区图片，100% 无损还原。');
    bullet('DOCX / DOC', 'Word 图文排版与医疗归档，标题干净无序号前缀，诊疗与处方图片按板块真实嵌入正文，重新导入精确还原。');
    bullet('XLSX / CSV', 'XLSX 三大工作表按 3 万字分片且标注“所属板块”；CSV 拆分为诊疗/处方双文字与双图片列，双向无损互通。');
    bullet('MD / TXT / HTML', '内置三大板块段落标题（无 1./2./3. 序号）、分区分图标记及离线医学样式，可直接在笔记软件或浏览器中图文查阅并导回。');

    // 七、注意事项与临床排坑避坑指南
    sectionHeader('七、注意事项与临床排坑避坑指南');
    bullet('慎用清理软件', '电脑管家或手机垃圾清理有时会清空浏览器站点数据，请将“沐源医话”加入清理白名单，并养成每周导出一次 JSON 归档的习惯。');
    bullet('密码严禁混淆', '配置坚果云 WebDAV 必须使用后台生成的 16 位独立应用密码，使用普通登录密码将导致 401 权限错误。');
    bullet('网页跨域与 APK 直连', '电脑网页端若同步坚果云提示跨域拦截，可填写 Web CORS 代理地址，或使用 Android 原生 APK 免代理直连同步。');
    bullet('安卓客户端导出目录', '安卓手机导出文档保存在“内部存储/文档(Documents)/沐源医话/”目录下，并自动调起系统分享菜单。');

    doc.end();
    stream.on('finish', () => resolve(outputPath));
    stream.on('error', reject);
  });
}

async function main() {
  const rootPdf = path.join(__dirname, '..', '沐源医话操作手册说明书.pdf');
  const publicPdf = path.join(__dirname, '..', 'public', '沐源医话操作手册说明书.pdf');
  
  await createPdf(rootPdf);
  console.log('Root PDF created at:', rootPdf, 'size:', fs.statSync(rootPdf).size);
  
  fs.copyFileSync(rootPdf, publicPdf);
  console.log('Public PDF copied to:', publicPdf, 'size:', fs.statSync(publicPdf).size);
}

main().catch(err => {
  console.error('Error generating PDF:', err);
  process.exit(1);
});
