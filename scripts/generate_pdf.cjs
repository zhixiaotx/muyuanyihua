const PDFDocument = require('pdfkit');
const fs = require('fs');
const path = require('path');

const FONT_CANDIDATES = [
  '/usr/share/fonts/truetype/arphic-gbsn00lp/gbsn00lp.ttf',
  '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc',
  '/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc',
  '/usr/share/fonts/opentype/unifont/unifont.otf',
];
const fontPath = FONT_CANDIDATES.find((p) => fs.existsSync(p));
if (!fontPath) {
  throw new Error('No CJK font found in system font directories.');
}

function createPdf(outputPath) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margins: { top: 40, bottom: 40, left: 45, right: 45 },
      info: {
        Title: '沐源医话操作手册说明书',
        Author: '沐源医话研发团队',
        Subject: '智能中医电子医案系统官方全平台操作手册（云同步/备份恢复/AI配置/升级防丢）',
        Keywords: '中医, 医案系统, WebDAV, 坚果云, AI API, JSON备份, 更新防丢, 操作手册'
      }
    });

    const stream = fs.createWriteStream(outputPath);
    doc.pipe(stream);
    doc.font(fontPath);

    // Header styling
    doc.fontSize(21).fillColor('#065f46').text('沐源医话 - 智能中医电子医案系统', { align: 'center' });
    doc.moveDown(0.25);
    doc.fontSize(12.5).fillColor('#059669').text('全平台操作手册与小白使用说明书（完整保姆级教程）', { align: 'center' });
    doc.moveDown(0.5);

    doc.rect(45, doc.y, 505, 42).fillAndStroke('#ecfdf5', '#a7f3d0');
    const boxY = doc.y + 8;
    doc.fontSize(9.2).fillColor('#064e3b').text(
      '适用端：Web 网页端 / Windows 便携版(x32&x64) / Android 原生 APK / iPad 平板。\n涵盖：坚果云 WebDAV 云同步、八大格式与云端 JSON 备份恢复、AI 接口小白配置、App 更新数据防丢指南。',
      55, boxY, { width: 485, lineGap: 3 }
    );
    doc.y = boxY + 42;
    doc.moveDown(0.7);

    function ensureSpace(minHeight = 70) {
      if (doc.y + minHeight > doc.page.height - doc.page.margins.bottom) {
        doc.addPage();
      }
    }

    function sectionHeader(title) {
      ensureSpace(60);
      doc.moveDown(0.4);
      const curY = doc.y;
      doc.rect(45, curY, 5, 17).fill('#065f46');
      doc.fontSize(12.5).fillColor('#065f46').text(`  ${title}`, 54, curY + 2);
      doc.moveDown(0.55);
    }

    function subHeader(title) {
      ensureSpace(40);
      doc.fontSize(10.5).fillColor('#0f172a').text(title);
      doc.moveDown(0.25);
    }

    function bodyText(text) {
      doc.fontSize(9.2).fillColor('#334155').text(text, { lineGap: 3.2 });
      doc.moveDown(0.35);
    }

    function bullet(title, content) {
      doc.fontSize(9.2).fillColor('#065f46').text(`• ${title}：`, { continued: true });
      doc.fillColor('#334155').text(content, { lineGap: 3 });
      doc.moveDown(0.22);
    }

    // 一
    sectionHeader('一、系统简介与核心亮点');
    bodyText('“沐源医话”专为解决传统纸质病历翻找慢、微信笔记无法对症对比、舌苔照难以同处方归档、个人自拟方难沉淀等临床痛点而打造：');
    bullet('秒级检索与微信风通讯录', '支持姓名、拼音首字母、手机号与标签毫秒过滤，点击直达完整历史医案时间轴。');
    bullet('极简图文工作台与草稿防丢', '清晰划分患者档案、诊疗记录（照片在上、文字在下）、处方用药与医嘱、独立患者备注；写到一半点“+ 添加患者”即时建档且草稿 100% 保留。');
    bullet('262 首伤寒金匮经方 + 自拟/拍照存方', '内置《伤寒论》《金匮要略》全量清洗去重经方，支持 TXT/JSON 批量导入、手机拍照存方与手动录入自拟方。');
    bullet('八大格式双向互通 + 实时进度条', '支持 JSON/TXT/MD/DOC/DOCX/XLSX/CSV/HTML 含图与方剂导出导入，导入全程实时显示开始、读取解析、写入进度百分比及成功/失败详情。');

    // 二
    sectionHeader('二、全平台快速安装与启动（Web / Windows / Android）');
    bullet('Web 网页端与 PWA 离线版', 'Chrome/Edge 点地址栏右侧“安装应用”，iPhone Safari 点分享“添加到主屏幕”，断网也能秒开看诊。');
    bullet('Windows 电脑便携版(x32/x64)', '从 GitHub Releases 下载对应压缩包解压到固定目录（如 D:\\沐源医话\\），双击“启动沐源医话.bat”，支持 Ctrl+P 打印 A4 病历。');
    bullet('Android 安卓原生 APK', '安装 Releases 中的 APK 后桌面生成翡翠葫芦图标；底部五等分单手导航，导入导出文件直存“内部存储/Documents/沐源医话/”。');

    // 三
    sectionHeader('三、日常临床看诊与拍照存方指南');
    bullet('舌苔照片与检查单压缩存储', '调起后置摄像头现场抓拍或相册多选导入，由 mediaProcessor 等比压缩至 1920px WebP/JPEG 并生成 320px 缩略图，按 SHA-256 去重存入独立 assets/ 目录。');
    bullet('导入方剂/自拟方/图片存方', '点击处方栏“导入方剂/自拟方”或“图片存方”，可多选 TXT/JSON 或直接拍纸质方，保存即汇入经典方剂参考库顶部。');
    bullet('安全防误删与 A4 打印', '删除患者、医案、图片、自拟方或快照均弹二次确认；支持电脑 A4 分页打印与手机一键“存为 PDF”。');

    // 四
    sectionHeader('四、云同步小白配置（坚果云 WebDAV / Alist / NAS / S3）');
    subHeader('1. 坚果云 WebDAV 2 分钟保姆级配置');
    bullet('第 1 步（获取应用密码）', '登录坚果云官网(jianguoyun.com) -> 右上角账号名 -> 账户信息 -> 安全选项 -> 第三方应用管理 -> 添加应用（名填“沐源医话”）-> 复制生成的 16 位专属密码（注意：严禁填写网页登录密码！）。');
    bullet('第 2 步（填入云同步弹窗）', '打开沐源医话右上角“云同步”，协议选 WebDAV，地址填 https://dav.jianguoyun.com/dav/，账号填注册邮箱，密码填 16 位应用密码，目录填 /沐源医话备份/。');
    bullet('第 3 步（端到端加密与开关）', '强烈建议勾选“开启端到端加密(AES-256-GCM)”并设好主密码（换机必须填一致）；可独立勾选备份或拉取时是否包含自拟/导入方剂与图片。');
    bullet('第 4 步（安卓原生免跨域说明）', '最新版安卓 APK 已注入原生 OkHttp WebDavHttp 通道，完整支持 PROPFIND/MKCOL，免代理直连；纯网页版若遇 CORS 拦截可填代理或换用 APK。');
    subHeader('2. 其他网盘与对象存储');
    bullet('Alist / 群晖 NAS / Nextcloud', 'Alist 地址填 http://IP:5244/dav/；群晖填 https://域名:5006/；Nextcloud 填 https://域名/remote.php/dav/files/用户名/。');
    bullet('S3 / R2 / MinIO / 阿里云 OSS', '协议选 S3，依次填入 Endpoint、Region(R2填auto)、Bucket、AccessKey 与 SecretKey 即可直连。');

    // 五
    sectionHeader('五、本地(ZIP混合包及8大格式)与云端 JSON 备份恢复教程');
    bullet('SQLite 混合 ZIP 包与八大格式', '新增 ZIP 混合包（含 app.db + assets/ SHA-256 去重媒体，可选 AES-256-GCM 加密 .enc.zip，导入自动审计缺失媒体），支持合并/跳过重复/覆盖三种策略，兼容八大格式互通。');
    bullet('导出与导入方剂独立复选框', '导出区与导入区均有独立勾选框控制是否带上“导入方剂/自拟方”与“图片存方”；取消导入勾选可 100% 保护本机现有方剂。');
    bullet('实时导入进度显示', '选择或粘贴文件后，顶部实时呈现“开始读取 -> 读取编码/解压 -> 正在解析 -> 等待确认 -> 正在写入 -> 导入成功(100%) / 导入失败”百分比进度，防止重复点击。');
    bullet('统一 storageApi 与 v2 自动迁移', '统一接口支持 PC(Tauri SQLite + assets)、Web(sqlite-wasm + OPFS)、Android 私有目录与微信小程序沙盒，自动升级至 SQLite v2 并保留旧库作双保险。');

    // 六
    sectionHeader('六、AI 大模型 API 接口详细小白配置');
    bodyText('点击顶部“API设置”管理接口，选好后永久生效绝不弹回默认。所有 API Key 100% 仅保存在本机 LocalStorage 中，绝不上云、绝不写入导出备份文件：');
    bullet('DeepSeek（推荐性价比）', '协议选 OpenAI 兼容接口；Base URL 填 https://api.deepseek.com/v1；模型填 deepseek-chat 或 deepseek-reasoner；在 platform.deepseek.com 申请 Key。');
    bullet('硅基流动 SiliconFlow', '协议选 OpenAI 兼容接口；Base URL 填 https://api.siliconflow.cn/v1；模型填 Qwen/Qwen2.5-72B-Instruct；在 cloud.siliconflow.cn 注册获取免费额度 Key。');
    bullet('阿里云通义千问 DashScope', '协议选 OpenAI 兼容接口；Base URL 填 https://dashscope.aliyuncs.com/compatible-mode/v1；模型填 qwen-max 或 qwen-plus。');
    bullet('Google Gemini / 自建或 Ollama', 'Gemini 选 Google SDK（模型填 gemini-4-hydrogen 等）；中转或本地 Ollama 选 OpenAI 兼容接口并填对应 .../v1 地址与模型名。');
    bodyText('提示：AI 智能辨证与助手仅作临床思路参考，最终治法与用药剂量仍须由执业中医师审方把关。');

    // 七
    sectionHeader('七、App / 网页更新后数据是否会丢失？（权威解答）');
    bullet('Web 网页版 / PWA', '❌ 不会丢失。同域名下刷新或升级前端，IndexedDB 采用安全增量建表升级，100% 保留旧数据（切勿清除浏览器站点数据或换用无痕模式）。');
    bullet('Windows 便携版', '❌ 不会丢失。只要保持同一电脑用户的同一浏览器及默认端口打开，所有档案完整留存；建议每周额外导出一次 JSON。');
    bullet('Android APK 同签名覆盖升级', '❌ 不会丢失。采用相同正式签名（release.jks）编译的新版 APK 直接覆盖安装，患者、照片、自拟方与同步配置 100% 保留。');
    bullet('Android 跨签名 / 点卸载重装', '⚠️ 卸载即清空！Android 系统一旦点“卸载应用”就会销毁本地沙盒数据。首次从临时测试版切换正式签名版前，请先导出一份 JSON 备份或完成一次云端同步，卸载安装新版后一键导入恢复，此后永久直接覆盖不丢数据。');

    // 八
    sectionHeader('八、日常使用注意事项与常见排坑清单');
    bullet('清理软件加白名单', '切勿用手机管家/360 一键清理浏览器“站点数据/缓存”；养成每周导出 1 份 JSON 备份的习惯。');
    bullet('Excel 改图用 XLSX', '系统导出的原版 CSV 可 100% 无损导回；如需用 Excel 打开编辑含大图的表格再保存，请使用 XLSX（防止 Excel 截断超长单元格）。');
    bullet('API Key 需在新机重填', '因隐私设计 API Key 绝不随备份与云同步走，更换新设备恢复数据后到“API设置”重新贴一次 Key 即可。');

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

main().catch((err) => {
  console.error('Error generating PDF:', err);
  process.exit(1);
});
