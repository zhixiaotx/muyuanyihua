# 沐源医话 - 智能中医电子医案系统 (TCM EHR System with Multi-Model AI & Local API Key Manager)

> 专为中医师打造的极速检索与结构化医案管理系统（深度融合智能日记与中医临床思维库）。彻底解决传统纸质病历与通用笔记应用（如Word、微信群记事、散乱便签）杂乱无章、查找繁琐、复诊无法对比的临床痛点。提供秒级老患者检索、新患者一键建档（看诊页内亦可随时增补新患者且不丢失当前输入）、**极简三大板块图文录入（患者档案与就诊信息、诊疗记录+图片导入、处方用药与医嘱+图片导入）**、**内置 3 组经方临床样例一键循环填入体验**、**舌苔照片/患者面象/医院化验单/检查报告图片本地私密存储与点击放大全屏预览**、**全项目删除操作二次确认安全弹窗（防误删）**、**262 首去重清洗后的《伤寒论》《金匮要略》及临床经典方剂库快速检索复制与加减**、八大格式按三大板块纯净无序号（不加 `1./2./3.`）含图双向导入导出（JSON、DOC、DOCX、XLSX、CSV、Markdown, TXT, HTML，文件名自动带本地年月日时分秒）、**全新多模型 AI 接口管理中心（支持自由添加、切换、编辑、删除多个 AI 接口秘钥：Google Gemini、DeepSeek、硅基流动 SiliconFlow、通义千问 Qwen、OpenAI、任何兼容 OpenAI 格式的自定义 API，所有 Key 纯本地加密存储绝不上云）**、WebDAV/S3 端到端加密云同步与 15 份本机时光机快照、纯离线PWA原生体验、**移动端底部五等分悬浮导航栏与彻底消除横向滑块**，以及全平台一键部署支持（GitHub Pages `gh-pages` 分支、Cloudflare Pages、Vercel、Netlify、Linux 独立服务器、虚拟主机、Windows x32/x64 桌面端与 Android 原生 APK）。

---

## 📂 一、项目文件结构与功能白皮书（小白保姆级学得会教程）

为了让完全没有编程背景的中医师、技术小白或二次开发人员能够一眼读懂整个项目，以下是本项目中**每一个文件与文件夹**的功能、作用及设计逻辑的详细拆解：

```text
/
├── server.ts                     # 【后端 API 服务核心（Express + Vite 中间件）】托管全栈服务与支持多模型 AI 代理转发接口（支持 Google SDK 与 OpenAI 兼容网关 /api/ai/analyze-case、/api/ai/chat）。
├── 沐源医话操作手册说明书.md     # 【全平台操作手册 Markdown 版】面向中医师与开发者的保姆级教程（含 Web、Windows、Android、坚果云 WebDAV 图文配置、多模型 AI 配置与八大格式等）。
├── 沐源医话操作手册说明书.html    # 【离线网页版操作手册】独立医学排版网页，支持双击直接在浏览器阅读，自带一键“打印 / 存为 PDF”按钮。
├── 沐源医话操作手册说明书.pdf     # 【标准 A4 排版官方 PDF 说明书】内置高质量中文字体编译出的官方 PDF 格式完整操作手册，可直接传输打印。
├── data/                         # 【中医经典名方原始与合并数据集】存放 8 份《伤寒论》《金匮要略》原始 JSON 资料，以及清洗去重合并后的总文件 `伤寒论与金匮要略经典方剂合集.json`（含 257 首纯正经方）。
├── scripts/
│   ├── generate_pdf.cjs          # 【官方 PDF 说明书编译脚本】基于 pdfkit 与开源中文字体，自动编译生成 A4 排版《沐源医话操作手册说明书.pdf》并同步拷贝至 public/。
│   └── merge_all_formulas.py     # 【经典方剂去重清洗合并脚本】自动解析 /data 下 8 份《伤寒论》《金匮要略》原始 JSON，统一异体字与别名、合并补充字段并生成前端库 `src/data/classicFormulas.json`。
├── .github/
│   └── workflows/
│       └── deploy.yml            # 【GitHub Actions 自动化流水线】CI/CD 构建脚本：代码推送到 main/master 分支时，自动递增版本号并生成升级日志，先打包推送前端至 gh-pages 分支部署网页端，同时自动打包 Windows x32/x64 桌面压缩包及注入原生图标的 Android APK。
├── assets/
│   └── android/
│       └── mipmap-*/             # 【Android 原生应用桌面图标集】48px–192px 标准分辨率的“沐源医话”翡翠金葫芦草药桌面图标，在 CI 编译 APK 时自动写入安卓工程。
├── capacitor.config.json         # 【移动端跨平台配置文件】Capacitor 原生打包配置，指定应用包名（com.tcm.clinic.ehr）、应用名（沐源医话）及将 dist 构建产物打包为 Android 原生 APK 的映射规则。
├── .env.example                  # 【环境变量模板文件】记录大模型辅助接口密钥配置（如 GEMINI_API_KEY），供开启 AI 智能辨证分析时参考。
├── .gitignore                    # 【Git 版本控制忽略清单】配置提交代码时自动忽略 node_modules、dist、.env 等临时产物或敏感文件。
├── index.html                    # 【单页面入口 HTML 文件】定义页面标题、视口缩放适配、多端图标、PWA 清单、分享预览大图及 React 挂载根节点（<div id="root">）。
├── metadata.json                 # 【平台应用元数据声明】记录应用名称, 描述及声明 MAJOR_CAPABILITY_SERVER_SIDE_GEMINI_API 大模型服务器调用权限。
├── package.json                  # 【项目依赖与脚本管理文件】声明核心依赖库（React 19、Tailwind CSS、Capacitor、Lucide 图标库、Google GenAI、Express 等）及启动开发（npm run dev）与打包编译（npm run build）脚本。
├── bun.lock                      # 【依赖版本锁定文件】锁定安装包的精确版本，确保不同电脑或云端流水线装出的依赖一致不出错。
├── tsconfig.json                 # 【TypeScript 编译器配置】定义代码强类型检查规则、ESNext 编译目标及 `@/*` 路径别名映射。
├── vite.config.ts                # 【Vite 现代构建配置】核心配置了 `base: './'` 相对路径，确保在 GitHub Pages 二级子目录或任意服务器部署时，静态资源绝不会出现 404 错误。
├── public/                       # 【原生静态公共资源目录】包含浏览器 Favicon、iOS 桌面图标、PWA 桌面应用图标、PWA 配置文件、分享封面图以及可供在线直接下载阅读的《沐源医话操作手册说明书》(.md/.html/.pdf)。
└── src/                          # 【源代码核心目录】
    ├── assets/images/            # 【应用内嵌视觉资源目录】存放高清“沐源医话”品牌 Logo 图标与中医工作台横幅插画。
    ├── data/
    │   └── classicFormulas.json  # 【经典方剂结构化总库】由脚本自动清洗去重生成的全量结构化 JSON。
    ├── App.tsx                   # 【全局根组件与状态中枢】统筹管理患者数据状态（patients）、医案状态（visits）、IndexedDB 本地持久化同步、视图切换及全局弹窗。
    ├── main.tsx                  # 【React 渲染入口文件】引入全局样式并使用 ReactDOM 将根组件 App 挂载至 index.html 的 root 节点。
    ├── index.css                 # 【全局样式核心表】引入 Tailwind CSS 样式引擎，配置隐藏视觉滚动条及完整 A4 多页 `@media print` 病历打印样式。
    ├── types.ts                  # 【TypeScript 数据模型定义】严谨定义 Patient、VisitRecord、Herb、FormulaTemplate、CloudSyncConfig 等接口。
    ├── mockData.ts               # 【开箱即用初始数据与全量方剂入口】内置真实中医临床演示档案，并全量导入 262 首完整经典方剂库。
    └── utils/                    # 【工具函数模块】
        │   ├── storageEngine.ts      # 【Moodiary 风格大容量本地存储引擎】基于 IndexedDB 持久化患者、医案、分区图片与删除墓碑，内置最多 15 份本机时光机快照。
        │   ├── cloudSync.ts          # 【多协议云端加密同步引擎】内置 WebDAV 与 S3，支持 AES-256-GCM 端到端信封加密与 LWW 双向合并。
        │   ├── aiApiConfig.ts        # 【NEW】多模型 AI 接口秘钥本地管理引擎（localStorage 存储，绝对不上传云端，支持 Google、DeepSeek、硅基流动、千问、OpenAI 等）。
        │   └── exportImport.ts       # 【全格式按三大板块纯净含图双向导入导出引擎】封装 JSON、DOC、DOCX、XLSX、CSV、Markdown、TXT、HTML 八大格式双向解析与生成，不添加 `1./2./3.` 序号前缀。
    └── components/               # 【业务组件库】
        ├── Navbar.tsx            # [`Navbar.tsx`] 顶部桌面导航栏，展示品牌 Logo、“沐源医话”标题与版本号徽章、在案患者统计、AI助手入口、方剂库、导入导出、云同步直达入口与“说明书”按钮。
        ├── MobileBottomNav.tsx   # [`MobileBottomNav.tsx`] 移动端底部常驻导航栏，专为手机触屏与单手拇指操作设计，五等分底部对齐网格，中心“开方看诊”圆形按钮上移浮出。
        ├── PatientSearch.tsx     # [`PatientSearch.tsx`] 首页患者检索工作台，支持姓名、拼音首字母、手机号、标签秒级检索。
        ├── ConsultationForm.tsx  # [`ConsultationForm.tsx`] 极简三大板块图文看诊表单，支持表单内随手新增患者不丢草稿、提供“✨ 填入样例”、舌苔化验单图片批量上传与经方库快速检索。
        ├── AIAssistantModal.tsx  # [`AIAssistantModal.tsx`] 【NEW】多模型智能中医助手弹窗，内置 AI 接口实时下拉切换、API 设置直达及一键当前医案辨证分析功能。
        ├── AiSettingsModal.tsx   # [`AiSettingsModal.tsx`] 【NEW】多模型 AI 接口秘钥配置弹窗，支持自由添加、编辑、切换、删除 Google、DeepSeek、硅基流动、千问、自定义 OpenAI 兼容接口，数据 100% 留本地绝不上云。
        ├── ConfirmModal.tsx      # [`ConfirmModal.tsx`] 全局高危操作确认弹窗，防误删。
        ├── NewPatientModal.tsx   # [`NewPatientModal.tsx`] 新建与编辑患者档案弹窗。
        ├── PatientHistoryModal.tsx # [`PatientHistoryModal.tsx`] 历史医案时间轴弹窗，支持倒序回溯、图片全屏放大预览、A4 打印与一键导出八大格式含图档案。
        ├── FormulaLibraryModal.tsx # [`FormulaLibraryModal.tsx`] 经典方剂参考库弹窗，内置 262 首经典名方，多行折行布局解决手机按钮裁剪问题。
        ├── BackupRestoreModal.tsx  # [`BackupRestoreModal.tsx`] 数据备份与多格式导入导出弹窗。
        ├── CloudSyncModal.tsx    # [`CloudSyncModal.tsx`] 本地存储与云端加密同步中心。
        └── DeploymentGuideModal.tsx# [`DeploymentGuideModal.tsx`] 三端软件使用说明书与多端部署指南弹窗。
```

---

## 🤖 二、多模型 AI 接口管理与智能中医助手（参考 Moodiary 架构）

本项目参考并升级了开源智能日记（Moodiary）的 AI 架构，创新性地内置了**多模型 AI 接口自由切换与本地安全管理系统**：
1. **多模型自由添加、切换、编辑与删除**：
   - 点击顶部导航栏或 AI 助手内的 **【API设置】** 按钮，即可打开秘钥配置中心。
   - 系统预置并完美支持：
     - **Google Gemini** (官方 SDK 模型，如 `gemini-4-hydrogen`)
     - **DeepSeek** (深度求索 `deepseek-chat` / `deepseek-reasoner`)
     - **硅基流动 (SiliconFlow)** (高性价比千问、Llama、DeepSeek 等托管模型)
     - **通义千问 (Qwen)** (阿里云 DashScope 兼容模式 `qwen-max`)
     - **自定义 OpenAI 兼容接口** (任意填入您自己的网关 URL 与 Model ID)。
2. **绝对安全：秘钥 100% 留本地，绝不上云**：
   - 所有配置的 API Key 与网关地址均通过 `localStorage` 严格保存在您的本地浏览器/客户端中。
   - **绝不参与任何云端加密同步（WebDAV / S3）**，也**绝不写入任何导出的 JSON/DOCX 备份文件**中，彻底杜绝秘钥外泄风险。
3. **一键辨证当前医案与智能临床问答**：
   - 医生可随时在看诊时点击 **“✨ 一键辨证当前医案”**，系统将自动调用您当前选中的 AI 接口，输出包含病机分析、辨证结论、方药点评与调护建议的专业中医报告。

---

## 📱 三、移动端（不同设备）深度适配与单页面体验

1. **彻底消除视觉滑块 (No Visible Scrollbars)**：
   - 在 `index.css` 中配置了全局 `overflow-x: hidden !important; max-width: 100vw !important;` 并在全站隐藏所有原生滚动条与底部横向滑块。
2. **移动端底部五等分悬浮导航栏 (`MobileBottomNav`)**：
   - 手机端底部常驻五等分网格，单手拇指轻松触达：🔍 检索档案、👤 新建患者、🩺 开方看诊（中心大圆钮上浮突出）、📖 经典方剂、💾 多端备份。

---

## 💾 四、数据备份与多格式含图导入导出支持

系统支持 **8 大主流格式**（JSON、DOC、DOCX、XLSX、CSV、Markdown、TXT、HTML）的双向导入与导出，**纯净无序号（不加 `1./2./3.`）**，并配备系统原生分享与离线浏览器打印功能。

---

## 🚀 五、GitHub Actions 自动化工作流与相对路径部署机制

1. **相对路径配置 (`base: './'`)**：在 `vite.config.ts` 中配置了 `base: './'`，无论部署在根目录还是二级子目录下，打包生成的资源链接均为相对路径，**彻底杜绝部署白屏坑**。
2. **GitHub Actions 自动化流水线 (`.github/workflows/deploy.yml`)**：自动递增版本号、打包推送 `gh-pages` 分支、构建 Windows x32/x64 便携压缩包及 Android 原生 APK 并发布到 GitHub Releases。

---

## 🌐 六、零基础小白本地上手与全平台保姆级部署教程

### 1. 3 分钟本地上手运行
```bash
# 1. 安装依赖
npm install --legacy-peer-deps

# 2. 启动开发服务器
npm run dev

# 3. 打包生成生产静态产物
npm run build
```

### 2. GitHub Pages 部署
1. 推送代码至 `main` 分支，等待 Actions 自动将 `dist/` 推送到 **`gh-pages` 分支**。
2. 在仓库 **Settings** -> **Pages** 中选择 `gh-pages` 分支与 `/ (root)` 目录保存即可。

### 3. Cloudflare Pages / Vercel / Netlify 部署
- 构建命令: `npm install --legacy-peer-deps && npm run build`
- 发布目录: `dist`

### 4. Linux 独立服务器 (VPS) + Nginx 部署
配置 Nginx 的 `try_files $uri $uri/ /index.html;` 即可完美支持 SPA 单页面路由。

---

## 🛠️ 七、编程遇见的坑与排错避坑手册 (Troubleshooting)

1. **二级子路径 404 白屏**：务必在 `vite.config.ts` 中设置 `base: './'`。
2. **视觉滚动滑块消除**：通过 `index.css` 的隐藏滚动条规则处理。
3. **移动端底部遮挡**：表单底部预留充足的 `pb-28` 安全边距。
4. **多模型 API Key 绝对私密**：API 配置只存本地 `localStorage`，不参与云端同步与文件导出，确保多设备共享医案时秘钥不泄露。
