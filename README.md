# 沐源医话 - 智能中医电子医案系统 (TCM EHR System)

> 专为中医师打造的极速检索与结构化医案管理系统。彻底解决传统纸质病历与通用笔记应用（如Word、微信群记事、散乱便签）杂乱无章、查找繁琐、复诊无法对比的临床痛点。提供秒级老患者检索、新患者一键建档（看诊页内亦可随时增补新患者且不丢失当前输入）、望闻问切四诊结构化录入、各模块自定义自由扩展、**舌苔照片与医院检查单本地私密存储**、经典方剂库快速加减、八大格式含图双向导入导出（JSON、DOC、DOCX、XLSX、CSV、Markdown、TXT、HTML，文件名自动带本地年月日时分秒）、AI智能辅助辨证、纯离线PWA原生体验、**移动端底部五等分悬浮导航栏与彻底消除横向滑块**，以及全平台一键部署支持（GitHub Pages `gh-pages` 分支、Cloudflare Pages、Vercel、Netlify、Linux 独立服务器、虚拟主机、Windows x32/x64 桌面端与 Android 原生 APK）。

---

## 📂 一、项目文件结构与功能白皮书（小白保姆级学得会教程）

为了让完全没有编程背景的中医师、技术小白或二次开发人员能够一眼读懂整个项目，以下是本项目中**每一个文件与文件夹**的功能、作用及设计逻辑的详细拆解：

```text
/
├── .github/
│   └── workflows/
│       └── deploy.yml            # 【GitHub Actions 自动化流水线】CI/CD 构建脚本：代码推送到 main/master 分支时，自动递增版本号（如 v1.0.1 → v1.0.2）并生成升级日志，打包推送前端至 gh-pages 分支部署网页端，同时自动打包 Windows x32/x64 桌面压缩包与 Android APK 并直接发布到仓库右侧的 GitHub Releases。
├── capacitor.config.json         # 【移动端跨平台配置文件】Capacitor 原生打包配置，指定应用包名（com.tcm.clinic.ehr）、应用名（沐源医话）及将 dist 构建产物打包为 Android 原生 APK 的映射规则。
├── .env.example                  # 【环境变量模板文件】记录大模型辅助接口密钥配置（如 GEMINI_API_KEY），供开启 AI 智能辨证分析时参考。
├── .gitignore                    # 【Git 版本控制忽略清单】配置提交代码时自动忽略 node_modules、dist、.env 等临时产物或敏感文件。
├── index.html                    # 【单页面入口 HTML 文件】定义页面标题（沐源医话 - 智能中医电子医案系统）、视口缩放适配规则（viewport）、SEO 搜索优化标签及 React 挂载根节点（<div id="root">）。
├── metadata.json                 # 【平台应用元数据声明】记录应用在 AI Studio 平台中的名称、描述以及声明大模型服务器调用权限。
├── package.json                  # 【项目依赖与脚本管理文件】声明核心依赖库（React 19、Tailwind CSS、Capacitor、Lucide 图标库、Google GenAI、xlsx、docx、jszip 等）及启动开发（npm run dev）与打包编译（npm run build）脚本。
├── bun.lock                      # 【依赖版本锁定文件】锁定安装包的精确版本，确保不同电脑或云端流水线装出的依赖一致不出错。
├── tsconfig.json                 # 【TypeScript 编译器配置】定义代码强类型检查规则、ESNext 编译目标及 `@/*` 路径别名映射。
├── vite.config.ts                # 【Vite 现代构建配置】核心配置了 `base: './'` 相对路径，确保在 GitHub Pages 二级子目录或任意服务器部署时，静态资源绝不会出现 404 错误。
├── public/                       # 【原生静态公共资源目录】存放未打包的原始图标、静态多媒体与预置图片资源（`public/assets/`）。
└── src/                          # 【源代码核心目录】
    ├── App.tsx                   # 【全局根组件与状态中枢】统筹管理患者数据状态（patients）、医案状态（visits）、LocalStorage 本地持久化同步、视图切换（检索页/看诊表单页）及全局弹窗（新建患者、历史医案、经典方库、备份导出、三端说明书）。
    ├── main.tsx                  # 【React 渲染入口文件】引入全局样式并使用 ReactDOM 将根组件 App 挂载至 index.html 的 root 节点。
    ├── index.css                 # 【全局样式核心表】引入 Tailwind CSS 样式引擎，配置中医特色的翡翠绿（Emerald）与古铜金（Amber）医学配色，并强制锁死横向滚动条，杜绝移动端横向滑块。
    ├── types.ts                  # 【TypeScript 数据模型定义】严谨定义 Patient（患者档案）、VisitRecord（望闻问切四诊医案与自定义字段）、Herb（中药药味克数）、FormulaTemplate（方剂库模板）等类型接口。
    ├── mockData.ts               # 【开箱即用初始数据】内置了真实中医临床档案（如胸痹、胃痞、眩晕案例）及《伤寒论》《金匮要略》等名方（小柴胡汤、四君子汤、瓜蒌薤白半夏汤等）。
    ├── utils/                    # 【工具函数模块】
    │   └── exportImport.ts       # 【全格式含图导入导出引擎】封装 JSON、DOC、DOCX、XLSX、CSV、Markdown、TXT、HTML 八大格式的双向解析与生成，导出文件名自动带本地年月日时分秒（如 2026-12-17 15-55-05），支持 Excel 30,000 字符安全分片存图及 DOCX 媒体图片按就诊关系精准还原。
    └── components/               # 【业务组件库】
        ├── Navbar.tsx            # 【顶部桌面导航栏】展示诊所名称“沐源医话”（手机端不换行完整展示）、在案患者统计、医案总数、方剂库入口、多格式数据备份与“说明书”按钮（手机端自动收起与底栏重复按钮，保证空间充裕）。
        ├── MobileBottomNav.tsx   # 【移动端底部常驻导航栏】专为手机触屏与单手拇指操作设计，采用五等分底部对齐网格，“开方看诊”圆形按钮上移浮出且文字齐平不截断，还包含“检索档案（直达并聚焦搜索框）”、“新建患者”、“经典方剂”、“多端备份”。
        ├── PatientSearch.tsx     # 【首页患者检索工作台】支持姓名（全名/模糊）、拼音首字母、手机号、诊断标签秒级即时过滤检索；未找到时提供一键新建档案并立即看诊通道。
        ├── ConsultationForm.tsx  # 【核心四诊开方表单】顶部支持“选择患者”旁直接点击“添加患者”或下拉“+ 添加新患者信息”并保留已输入内容；涵盖望闻问切四诊录入与模块专属“+ 自定义补充内容”；中药处方克数加减；**手机直接拍照/本地导入舌苔照片与检查单**；医生随记与 AI 辨证。
        ├── NewPatientModal.tsx   # 【新建患者档案弹窗】收集患者姓名、性别、年龄、手机号、临床标签、药物过敏史与住址，自动写入本地建档日期并支持自定义保存按钮文案。
        ├── PatientHistoryModal.tsx # 【历史医案时间轴弹窗】按就诊时间倒序回溯历次看诊过程；支持“修改此医案”功能；顶部支持打印与一键导出**该患者专属** JSON/DOC/DOCX/XLSX/CSV/MD/TXT/HTML 全格式含图档案；直观展示四诊、处方、自定义补充及**高清查看舌苔与检查单照片**。
        ├── FormulaLibraryModal.tsx # 【经典方剂参考库弹窗】支持按方剂名、分类、主治症候模糊检索古代传世名方，一键查阅药味与剂量配比。
        ├── BackupRestoreModal.tsx  # 【数据备份与多格式导入导出弹窗】支持一键导出与导入 JSON、DOC、DOCX、XLSX、CSV、Markdown (.md)、TXT 与 HTML 八大格式，舌苔照片与检查单图片全程随文档同步导出与恢复，导出文件名自动带年月日时分秒时间戳。
        └── DeploymentGuideModal.tsx# 【三端软件使用说明书与多端部署指南弹窗】分标签图文详解“软件操作说明书”、“Web 网页端”、“Windows 电脑端（x32/x64）”及“Android 安卓端”的安装、离线运行、看诊操作与防丢备份步骤。
```

> 💡 **小白速查表：如果我想改某个地方，应该打开哪个文件？**
> - 想改顶部标题或右上角按钮 → `src/components/Navbar.tsx`
> - 想改手机底部 5 个导航按钮 → `src/components/MobileBottomNav.tsx`
> - 想改四诊录入项或方剂加减 → `src/components/ConsultationForm.tsx`
> - 想改预置的演示患者或经典方剂 → `src/mockData.ts`
> - 想改导出 Excel / Word / JSON / HTML 的格式 → `src/utils/exportImport.ts`
> - 想改打印排版或隐藏屏幕滑块 → `src/index.css` 与 `src/components/PatientHistoryModal.tsx`
> - 想改部署子路径或自动化打包 → `vite.config.ts` 与 `.github/workflows/deploy.yml`

---

## 📱 二、移动端（不同设备）深度适配与单页面体验

针对中医师在**小屏手机（320px–375px，如 iPhone SE / 小屏安卓）、主流全面屏手机（390px–430px）、平板电脑（iPad / 安卓平板）以及电脑桌面端**上的临床操作场景，系统进行了专项针对性优化：

1. **电脑端与移动端彻底隐藏视觉滑块 (No Visible Scrollbars)**：
   - 在桌面端及手机端均常会遇到右侧原生粗滚动条或底部横向晃动滑块破坏界面整洁。本项目在 `index.css` 中配置了全局 `overflow-x: hidden !important; max-width: 100vw !important;`，并对全站元素统一设置 `scrollbar-width: none !important;`、`-ms-overflow-style: none !important;` 及 `::-webkit-scrollbar { display: none !important; width: 0px !important; height: 0px !important; }`，在保留鼠标滚轮与手指触控顺畅滚动的同时，**彻底隐藏右侧及底部视觉滑块**。
2. **不同尺寸手机顶栏与弹窗自适应**：
   - **顶部导航栏 (`Navbar`)**：在 `< 380px` 超窄屏手机上自动精简徽章前缀仅保留版本号（如 `v1.0.1`），确保“沐源医话”标题、版本号与右上角“说明书”按钮一行完整展示，绝不截断成省略号。
   - **患者医案导出与时间轴弹窗 (`PatientHistoryModal`)**：手机端点击“导出此患者”时自动切换为屏幕正中自适应弹出卡片（带遮罩与快速关闭按钮），避免下拉菜单超出屏幕左侧；医案详情卡片在手机单列、平板/电脑双列自适应排版。
3. **移动端底部五等分悬浮导航栏 (`MobileBottomNav`)**：
   - 手机端页面底部固定常驻五等分对齐网格，支持单手拇指轻松触达：
     - 🔍 **检索档案**：任意页面一键回到首页并自动聚焦搜索框。
     - 👤 **新建患者**：现场有新患者来访时，一键调出建档窗口。
     - 🩺 **开方看诊**：中心圆形大按钮通过 `-mt-7` 向上浮出，下方文字“开方看诊”与其他四项水平齐平且完整显示。
     - 📖 **经典方剂**：快速翻阅伤寒金匮经典配伍。
     - 💾 **多端备份**：随时导出八大格式数据或导入新资料。
4. **安全触控距离、打印支持与防遮挡边距**：
   - 原生适配全面屏手机底部手势横条（`pb-[max(0.65rem,env(safe-area-inset-bottom))]`），表单与列表底部均设置 `pb-28` 安全缓冲距离，确保滚动到底部时保存按钮绝不被底栏盖住。
   - 点击 **“打印医案”** 时支持整份病历分页 A4 打印，并在手机浏览器或 App 内自动弹出“打印 / 存为 PDF 助手”，支持一键拉起系统打印、分享至微信/WPS/打印机或下载 A4 打印单（`.html`）。

---

## 📷 三、舌苔照片与检查单本地存储说明

中医师常问：**“患者的舌头照片、医院化验单能否保存？会不会泄露患者隐私？”**

- **100% 本地私密存储（Local-First）**：
  - 本系统拍摄或导入的**舌苔照片、舌底络脉图、医院CT/B超报告、生化化验单等**，均直接转换为安全编码存储于您当前设备的浏览器内部数据库（IndexedDB / LocalStorage）中。
  - **绝不经过任何第三方云端图床或外部服务器**，杜绝泄密风险，即便在无网环境下也能毫秒级加载调阅。
- **支持现场直接拍照与相册导入**：
  - 点击看诊表单中的 **“拍照 / 导入电脑手机图片”**，手机端会自动调用相机（`capture="environment"` 属性）直接对准患者舌苔现场抓拍，也可从本地相册或电脑文件中批量多选上传。
  - 在患者历史医案中，所有照片按诊疗时间轴归档，点击即可在新窗口放大预览。

---

## 💾 四、数据备份与多格式含图导入导出支持

系统在**“全局数据备份弹窗”**与**“单个患者历史医案顶部”**均支持 **8 大主流格式** 的双向导入与导出，并且**无论导出全部患者还是导出单个患者，舌苔照片、检查单图片都会随文档一起同步处理，绝不丢失图片**；同时导出后会立即出现**“系统分享 / 存到手机”、“再次下载”、“复制内容”**操作条，兼容 iPhone Safari、安卓 Chrome、微信内置浏览器及安卓 APK：

| 格式名称 | 适用场景 | 含图导出与导入机制 |
| :--- | :--- | :--- |
| **JSON** | 完整数据备份与设备迁移 | 原生保留所有患者、医案、自定义字段及高清 Base64 图片数组，换设备时一键无缝还原。 |
| **DOC** | 传统 Word / WPS 打印归档 | 导出兼容 Word/WPS 的 `.doc` 图文文档，直接在文内嵌显舌苔与检查单照片，并附隐藏还原段；导入时无损恢复文字与图片。 |
| **DOCX** | 现代标准 Office Word 文档 | 通过 OOXML 原生打包生成 `.docx` 二进制文档，将每张照片真实写入 `word/media/*` 并在文内高清排版；导入时按文档关系精确提取并还原各次就诊对应图片。 |
| **XLSX (Excel)** | 临床科研统计与全量表格备份 | 导出包含 `医案明细`、`患者档案`、`诊疗图片数据` 三个工作表；图片数据自动按 30,000 字符安全分片存储，彻底突破 Excel 单元格长度限制，导入时自动无损拼接还原图片。 |
| **CSV** | 通用电子表格交换 | UTF-8 BOM 编码防乱码，末尾列携带图片 Base64 数据，导出和导入均可完整保留图片与病历。 |
| **Markdown (.md)** | 个人知识库与笔记软件 | 内嵌标准 `![诊疗图片](data:image/...)` 语法，在 Obsidian/Typora 中可直接看图，导入时自动提取图片与结构化数据。 |
| **TXT** | 轻量级纯文本与长期留档 | 在文末附带图片编码与结构化恢复段，兼顾人类阅读与图片随行导入导出。 |
| **HTML** | 独立离线网页病历报告 | 内置医学卡片样式并直接嵌入高清 `<img>` 照片，双击浏览器即可看病历与图片，导入时自动解析 DOM 图片。 |

---

## 📖 四-B、软件使用说明书（Windows 电脑端 / Android 安卓端 / Web 网页端）

点击软件顶部右上角的 **“说明书”** 按钮，即可在软件内部随时查阅以下全端使用指引：

### 1. Web 网页端使用说明
- **在线即开即用**：支持 Chrome、Edge、Safari、Firefox 等主流浏览器打开使用。
- **离线 PWA 桌面化**：首次访问后点击浏览器地址栏右侧的 **“安装沐源医话”**（或菜单 → “添加到主屏幕”），即可脱离浏览器框体独立运行，无网络时依然能正常查阅、开方与导出。

### 2. Windows 电脑端（Win10 / Win11 / x32 & x64）使用说明
- **方式一（推荐）：浏览器一键安装为 Windows 桌面应用**
  1. 用 Edge 或 Chrome 浏览器打开系统网址；
  2. 点击地址栏右侧 **“安装应用”** 图标并勾选“创建桌面快捷方式”；
  3. 之后双击桌面 **“沐源医话”** 图标即可独立窗口运行，支持 `Ctrl + P` 一键打印病历。
- **方式二：使用 GitHub Releases 便携压缩包**
  1. 前往仓库右侧 **Releases** 下载最新版本中的 `muyuan-yihua-v1.0.x-windows-x64-portable.zip`（64位）或 `muyuan-yihua-v1.0.x-windows-x32-portable.zip`（32位）；
  2. 解压至本地磁盘或随身 U 盘，在解压目录启动轻量本地静态服务器（如 `npx serve .`）即可在完全断网的诊室电脑中运行。
- **安全提醒**：切勿使用清理软件随意清除浏览器站点存储；建议定期点击“数据备份”导出 JSON 或 DOCX/XLSX 归档。

### 3. Android 安卓端（手机 / 平板）使用说明
- **安装方式**：在 GitHub Releases 下载最新版的 `muyuan-yihua-v1.0.x-android.apk` 安装到安卓设备（桌面显示为 **沐源医话**），或用手机浏览器点击“添加到主屏幕”。
- **单手临床操作**：
  1. 手机底部固定 5 个快捷按钮：**检索档案**（自动回到首页并聚焦搜索框）、**新建患者**、**开方看诊**（中心大圆钮）、**经典方剂**、**多端备份**；
  2. 看诊时点击 **“拍照 / 导入图片”** 直接调起手机后置摄像头拍摄舌苔或化验单；
  3. 换手机或卸载前，务必先点击右下角 **“多端备份”** 导出 JSON 完整备份，以免手机沙盒清理导致数据丢失。

---

## 🚀 五、GitHub Actions 自动化工作流与相对路径部署机制

### 1. 核心关键：相对路径配置 (`base: './'`)
在 Web 前端开发中，如果使用默认的绝对路径 `/`，一旦将应用部署在 GitHub Pages（例如 `username.github.io/my-tcm/`）或服务器的二级子目录中，所有 CSS、JS 与图片资源都会请求到根域名，导致经典的**白屏与 404 错误**。
- 本项目在 `vite.config.ts` 中明确配置了 `base: './'`，无论部署在根目录还是任意子目录下，打包生成的资源链接均为相对路径，**彻底杜绝部署白屏坑**。

### 2. GitHub Actions 自动化流水线 (`.github/workflows/deploy.yml`)
本工作流严格遵循 **“自动递增版本号 → 打包部署 `gh-pages` → 构建三端安装包并自动生成升级日志发布到 Releases”** 的标准全自动路线：
1. **自动计算并递增版本号（`prepare-version`）**：
   - 每次向 `main`/`master` 推送代码或手动触发工作流时，自动读取历史最新 `v1.0.*` 标签并递增小版本号（如 `v1.0.1` → `v1.0.2`），自动注入软件顶部版本徽章与 Android APK 版本号。
2. **先打包并推送至 `gh-pages` 分支**：
   - 自动在 Ubuntu 虚拟环境中执行 `npm install --legacy-peer-deps` 与 `npm run build` 生成相对路径产物 `dist/`。
   - 自动写入 `.nojekyll` 并通过原生 Git 提交将 `dist/` 内容直接推送至仓库的 **`gh-pages` 分支**。
3. **自动打包 Windows / Android 并生成升级日志直发 GitHub Releases**：
   - 自动在 Windows 虚拟环境中打包生成带版本号的 `muyuan-yihua-v1.0.x-windows-x64-portable.zip` 与 `muyuan-yihua-v1.0.x-windows-x32-portable.zip`。
   - 自动拉取 Android SDK 并利用 Capacitor + Gradle 构建版本化的 Android 原生 APK（`muyuan-yihua-v1.0.x-android.apk`）。
   - 打包完成后无需手动打 Tag，流水线会自动汇总两次发布间的提交记录生成中文**升级更新日志（Release Notes）**，自动创建版本 Tag 并将 Windows 压缩包与 Android APK 直接上传发布到仓库右侧的 **Releases** 栏目供用户直接下载！

---

## 🌐 六、零基础小白本地上手与全平台保姆级部署教程

### 教程 0：零基础小白在自己电脑上跑起来（3 分钟本地上手）
如果您从未接触过编程，只需 3 步就能在自己电脑上启动本项目并打包：
1. 安装 [Node.js（建议 22 / 24 LTS 版本）](https://nodejs.org/)，安装过程一路点“下一步”即可。
2. 在项目文件夹空白处右键打开终端（Windows 可用 PowerShell / CMD），依次输入下面两条命令：
   ```bash
   npm install --legacy-peer-deps
   npm run dev
   ```
3. 看到终端提示 `http://localhost:3000` 后，按住 `Ctrl` 点击链接即可在浏览器看到完整界面！若需打包成可部署到任意服务器的静态文件夹，运行：
   ```bash
   npm run build
   ```
   执行完毕后会生成一个 **`dist/` 文件夹**，里面就是可直接上线的全套网页文件。

### 教程 1：GitHub Pages 部署（先打包推送 `gh-pages` 分支，再部署 `gh-pages` 分支）
1. 在 GitHub 上新建一个仓库（如 `muyuan-medical`）。
2. 在本地项目根目录运行以下命令推送源码到 `main` 分支：
   ```bash
   git init
   git add .
   git commit -m "feat: init muyuan medical EHR"
   git branch -M main
   git remote add origin https://github.com/您的GitHub用户名/您的仓库名.git
   git push -u origin main
   ```
3. 等待约 1 分钟，点击仓库顶部 **Actions** 标签确认 `Build and Deploy` 运行成功——此时工作流已自动完成 `npm run build` 并将打包后的 `dist/` 推送到了 **`gh-pages` 分支**。
4. 打开 GitHub 仓库页面，进入 **Settings** -> **Pages**：
   - 在 **Build and deployment** -> **Source** 下拉菜单中选择 **Deploy from a branch**；
   - 在 **Branch** 下拉菜单中选择 **`gh-pages`** 分支与 **`/ (root)`** 目录，点击 **Save**。
5. 等待约 1 分钟部署完成，刷新页面即可看到访问地址：`https://您的用户名.github.io/您的仓库名/`。

> 💡 **手动打包推送 `gh-pages` 分支备选命令**（如果不想用 GitHub Actions）：可在本地执行 `npm run build` 后，使用 `npx gh-pages -d dist` 一键把 `dist/` 推送至 `gh-pages` 分支。

### 教程 2：Cloudflare Pages 部署（全球高速 CDN 加速）
1. 注册并登录 [Cloudflare Dashboard](https://dash.cloudflare.com/)。
2. 在左侧菜单点击 **Workers & Pages** -> **Create application** -> 选择 **Pages** -> 点击 **Connect to Git**。
3. 授权并选中您的 GitHub 医案仓库，生产分支选择 `main`（若希望直接托管已编译好的文件，也可选择 `gh-pages` 分支并将构建命令留空）。
4. 若从源码分支（`main`）自动构建，构建设置填入：
   - **Framework preset**: `Vite`
   - **Build command**: `npm install --legacy-peer-deps && npm run build`
   - **Build output directory**: `dist`
5. 点击 **Save and Deploy**，Cloudflare 将在全球数百个边缘节点部署您的应用并自动签发 HTTPS 证书。

### 教程 3：Vercel 部署（秒级全自动上线）
1. 注册登录 [Vercel 官网](https://vercel.com/)。
2. 点击右上角 **Add New...** -> 选择 **Project**。
3. 从 GitHub 列表中选择本项目仓库点击 **Import**。
4. 如需避免可选依赖版本冲突，可在 **Build & Development Settings** 中将 **Install Command** 设为 `npm install --legacy-peer-deps`，**Build Command** 保持 `npm run build`，**Output Directory** 为 `dist`，直接点击 **Deploy** 即可上线。

### 教程 4：Netlify 部署
1. 登录 [Netlify](https://www.netlify.com/)。
2. 点击 **Add new site** -> **Import an existing project**，授权连接 GitHub 仓库。
3. 在构建设置中填入：
   - **Build command**: `npm install --legacy-peer-deps && npm run build`
   - **Publish directory**: `dist`
4. 点击 **Deploy site**；也支持直接把本地执行 `npm run build` 产出的 `dist` 文件夹拖拽进 Netlify Drops 页面实现 10 秒零配置上线。

### 教程 5：Linux 独立服务器 (VPS) + Nginx 部署
如果您租用了阿里云、腾讯云、华为云等云服务器（CentOS / Ubuntu / Debian）：
1. 在本地或服务器上编译出静态文件：
   ```bash
   npm install
   npm run build
   ```
2. 将生成的 `dist/` 文件夹内的所有内容上传到服务器目录（例如 `/var/www/muyuan/`）。
3. 编辑服务器 Nginx 配置文件（如 `/etc/nginx/conf.d/muyuan.conf` 或在宝塔面板网站设置中修改）：
   ```nginx
   server {
       listen 80;
       server_name your-clinic-domain.com; # 替换为您的域名或服务器IP
       root /var/www/muyuan;
       index index.html;

       # 单页面应用 SPA 路由重定向配置（防止刷新报 404）
       location / {
           try_files $uri $uri/ /index.html;
       }

       # 开启 Gzip 传输压缩，极大提升移动端加载速度
       gzip on;
       gzip_types text/plain text/css application/json application/javascript text/xml application/xml application/xml+rss text/javascript;
   }
   ```
4. 执行 `nginx -t && nginx -s reload` 重载 Nginx，即可通过域名或 IP 访问。

### 教程 6：传统虚拟主机（cPanel / 宝塔静态站点）
1. 在本地执行 `npm run build`。
2. 打开压缩软件，将 `dist/` 目录内部的所有文件（包含 `index.html`、`assets/` 文件夹等）打成 `zip` 包。
3. 通过主机 FTP 或文件管理器上传至虚拟主机的网站根目录（通常为 `public_html` 或 `wwwroot`），直接解压即可使用。

### 教程 7：Android 原生 APK 本地打包与安装
如果您希望在本地自己修改代码并生成 `.apk` 安装包：
1. 确保电脑已安装 Node.js 24+、JDK 21 和 [Android Studio](https://developer.android.com/studio)。
2. 在项目根目录执行：
   ```bash
   npm install --legacy-peer-deps
   npm run build
   npx cap add android
   npx cap sync android
   npx cap open android
   ```
3. Android Studio 将自动加载项目，在顶部菜单点击 **Build** -> **Build Bundle(s) / APK(s)** -> **Build APK(s)**。
4. 编译完成后点击右下角 `locate` 找到 `app-debug.apk`，通过微信或数据线发送到手机上即可直接点击安装使用。

---

## 🛠️ 七、编程遇见的坑与排错避坑手册 (Troubleshooting)

在搭建和二次开发本项目时，研发团队总结了以下几个最容易碰到的“大坑”和标准解法，供您参考：

### 坑 1：二级子路径部署出现 404 白屏
- **现象**：本地运行正常，推送到 GitHub Pages 后打开是一片空白，浏览器控制台报错 `Failed to load resource: 404 not found`。
- **原因**：Vite 默认打包 base 为绝对路径 `/`，在 `username.github.io/repo-name/` 环境下，浏览器会去请求 `username.github.io/assets/...`，导致资源全部找不到。
- **避坑解法**：在 `vite.config.ts` 中必须加入 `base: './'` 相对路径配置，这样所有编译出来的引用链接都是相对于当前目录。

### 坑 2：电脑端与移动端出现底部或右侧视觉滚动滑块
- **现象**：手机打开网页时底部出现横向晃动滑块，或在电脑/手机端页面及弹窗右侧显示出原生粗滚动条滑块。
- **原因**：部分容器内容超宽或浏览器默认渲染系统级右侧滚动条。
- **避坑解法**：在根元素应用 `overflow-x: hidden !important; max-width: 100vw !important;`，并在 `index.css` 中对全站设置 `scrollbar-width: none !important;`、`-ms-overflow-style: none !important;` 以及 `::-webkit-scrollbar { display: none !important; width: 0px !important; height: 0px !important; }`，在保留鼠标滚轮和手指正常上下滑动的同时彻底隐藏所有视觉滑块。

### 坑 3：React 表单中变量名声明冲突导致 Rollup 打包失败
- **现象**：本地开发不报错，运行 `npm run build` 时报错 `Identifier 'xxx' has already been declared`。
- **原因**：在扩展望诊、闻诊、问诊等多模块自定义字段时，容易复制粘贴相同名字的 state（例如把问诊的自定义备注命名为了与闻诊一样的 `wenZhenCustom`）。
- **避坑解法**：各模块变量严格按业务语义命名（如 `wangZhenCustom`、`wenZhenCustom`、`wenZhenInquiryCustom`、`qieZhenCustom`），确保每个状态变量独一无二。

### 坑 4：移动端底部导航栏遮挡住了保存按钮
- **现象**：手机浏览到表单最底部时，“保存看诊资料”按钮正好被固定在底部的导航栏盖住，无法点击。
- **原因**：固定定位元素（`fixed bottom-0`）脱离了普通文档流，底部内容如果边距不足就会被重叠遮挡。
- **避坑解法**：在表单容器末尾增加充足的内边距 `pb-28 md:pb-12`，让页面能向上滚出足够的安全距离。

### 坑 5：手机直接拍照没有调起摄像头
- **现象**：点击“拍照 / 导入图片”，手机弹出的只是相册文件管理器，而不是拍照界面。
- **原因**：`<input type="file" />` 缺少 capture 属性。
- **避坑解法**：在文件输入标签中增加 `accept="image/*" capture="environment"`，移动端浏览器会自动调起手机后置摄像头供现场取景。

### 坑 6：Excel (.xlsx) 导出图片时报错或图片被截断
- **现象**：一张高清舌苔照片转为 Base64 编码后长度往往超过 10 万字符，而 Excel 规定单个单元格最多只能存 **32,767 个字符**，直接写入会导致生成 `.xlsx` 失败或图片损坏。
- **避坑解法**：本项目在 `src/utils/exportImport.ts` 中将每张图片的 Base64 自动按 30,000 字符切分为多个单元格（`数据分片_1`, `数据分片_2`...），并在导入 `.xlsx` 时自动按顺序拼接还原，完美实现 Excel 文档带图无损导入导出！

### 坑 7：导出文件名包含英文冒号 `:` 在 Windows 或手机端保存异常
- **现象**：若在文件名中使用 `2026-12-17 15:54:08` 里的英文冒号 `:`，Windows NTFS 文件系统会拒绝创建文件或由浏览器自动替换成乱码下划线，且直接使用 `toISOString()` 会变成 UTC 零时区时间（慢 8 小时）。
- **避坑解法**：在 `src/utils/exportImport.ts` 中专门编写 `getDateTimeStamp()` 获取本地系统年月日时分秒，并格式化为跨平台完全合法的 `2026-12-17 15-54-08`，保证 Win / Mac / Android / Linux 均可顺畅保存并准确体现本地时间。

### 坑 8：GitHub Actions 自动推送 `gh-pages` 分支时报错 `Permission denied (403)`
- **现象**：工作流运行到 `Deploy to gh-pages branch` 步骤时报错无法推送分支。
- **避坑解法**：必须在 `.github/workflows/deploy.yml` 顶部显式声明 `permissions: contents: write`，同时确认 GitHub 仓库的 **Settings** -> **Actions** -> **General** -> **Workflow permissions** 已勾选 **Read and write permissions**。

### 坑 9：移动端顶部标题截断或底部“开方看诊”文字显示不全
- **现象**：在 360px 窄屏手机上，顶部“沐源医话”被缩写成 `沐源...`，底部大圆按钮下方的“开方看诊”贴底被截断。
- **避坑解法**：顶栏移除 `truncate` 改用 `whitespace-nowrap` 并在手机端隐藏与底栏重复的按钮；底栏采用 `grid grid-cols-5 items-end` 五等分底部对齐网格，中心圆形按钮使用 `-mt-7` 上移浮出并增加 `pb-[max(0.65rem,env(safe-area-inset-bottom))]`，确保所有文字齐平清晰。

### 坑 10：在看诊页面中途添加新患者时触发嵌套 `<form>` 警告或丢失已填内容
- **现象**：医生写到一半发现忘了建档，若跳回首页新建患者会导致当前输入的四诊草稿清空，或将弹窗写在主表单 `<form>` 内部导致点击保存弹窗同时提交外层表单。
- **避坑解法**：在 `ConsultationForm.tsx` 的选择患者区域直接提供“添加患者”按钮，并将 `<NewPatientModal>` 渲染在主 `</form>` 外部，保存新患者后自动回填选中并保留当前表单全部录入内容。

### 坑 11：GitHub Actions 报错 `Dependencies lock file is not found`
- **现象**：运行 `build-web-and-gh-pages` 时在 `Set up Node.js` 步骤直接失败，提示找不到 `package-lock.json, npm-shrinkwrap.json, yarn.lock`。
- **原因**：在工作流 `.github/workflows/deploy.yml` 中启用了 `cache: 'npm'`，该选项强制要求仓库根目录存在 `package-lock.json`，而本项目使用 `bun.lock`。
- **避坑解法**：移除 `actions/setup-node` 中的 `cache: 'npm'` 配置，同时将 Node.js 升级至 `24`、Android 编译 JDK 升级至 `21`（匹配 Vite 8 与 Capacitor 9 要求），重新推送后即可顺利通过。

### 坑 12：CI 中 `npm install` 报对等依赖冲突（exit code 1）及 `Node.js 20 is deprecated` 警告
- **现象**：工作流运行 `npm install` 时因 `esbuild@^0.25.0` 与 `vite@8` 的可选对等依赖版本差异而报错退出（exit code 1），或提示 `actions/checkout@v4`、`actions/setup-node@v4` 的 Node 20 运行时已弃用。
- **避坑解法**：在 `.github/workflows/deploy.yml` 中统一使用 `npm install --legacy-peer-deps`，并将官方 Action 升级为原生支持 Node 24 的 `actions/checkout@v6`、`actions/setup-node@v6`、`actions/upload-artifact@v6`、`actions/download-artifact@v6`、`actions/setup-java@v5`，同时用原生 Git 推送 `gh-pages` 分支，彻底消除报错与警告。

### 坑 13：移动端“导出此患者”下拉菜单在窄屏下被左侧裁切或显示不全
- **现象**：手机端打开患者历史医案后点击右上角“导出此患者”，`w-80 right-0` 的悬浮菜单向左溢出屏幕边缘或被外层圆角容器裁切。
- **避坑解法**：在 `PatientHistoryModal.tsx` 中使用响应式定位，桌面端保持右上按钮下拉展开，手机端（`< sm`）切换为 `fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[calc(100vw-2rem)]` 全屏居中卡片，确保任何尺寸手机都能完整点选 8 种导出格式。

### 坑 14：构建成功但仓库右侧 `Releases` 仍显示 `No releases published`
- **现象**：工作流运行成功并生成了 Artifacts，但 GitHub 仓库主页右侧 Releases 始终为空，且缺少自动递增版本号与升级日志。
- **避坑解法**：移除 `github-release` 仅限手动 `refs/tags/v*` 的触发限制；新增 `prepare-version` 任务自动读取历史标签递增 `v1.0.x` 版本号并注入网页与 APK，构建后自动汇总两次版本间的 Git 提交记录生成中文升级日志，并通过 `softprops/action-gh-release@v3` 自动创建标签并将压缩包与 APK 直接发布至 Releases。

### 坑 15：移动端点击导出（JSON/TXT/MD/DOC/XLSX/CSV/HTML）或“打印医案”无反应
- **现象**：在 iOS Safari、安卓 Chrome、微信内置浏览器或安卓 APK WebView 中点击导出后没有文件保存，或点击 `window.print()` 无反应、打印只截出第一屏。
- **避坑解法**：
  1. 在 `src/utils/exportImport.ts` 中禁止同步立即调用 `URL.revokeObjectURL(url)`（改为延迟 60 秒销毁），防止移动端浏览器尚未读取 Blob 就被提前释放；
  2. 为每次导出返回文件对象并在弹窗中显示操作栏，提供手机原生的 **Web Share 系统分享（`navigator.share` 自动兼容多 MIME 类型）**、**再次下载** 与 **复制全文** 兜底功能；
  3. 在 `src/index.css` 新增 `@media print` 样式隐藏无关按钮与背景、取消弹窗高度限制实现全篇分页打印，并在 `window.print()` 被手机端/WebView 拦截时自动弹出“打印 / 存为 PDF 助手”（支持分享给打印机/WPS 或下载自带打印按钮的 `.html` 打印单）。
