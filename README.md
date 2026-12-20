# 沐源医话 - 智能中医电子医案系统 (TCM EHR System)

> 专为中医师打造的极速检索与结构化医案管理系统。彻底解决传统纸质病历与通用笔记应用（如Word、微信群记事、散乱便签）杂乱无章、查找繁琐、复诊无法对比的临床痛点。提供秒级老患者检索、新患者一键建档（看诊页内亦可随时增补新患者且不丢失当前输入）、望闻问切四诊结构化录入、各模块自定义自由扩展、**舌苔照片与医院检查单本地私密存储与点击放大全屏预览**、**全项目删除操作二次确认安全弹窗（防误删）**、**262 首去重清洗后的《伤寒论》《金匮要略》及临床经典方剂库快速检索复制与加减**、**自拟方/验方 TXT、JSON、图片及手动录入导入（自动汇入经典方剂参考库，并随八大格式导入导出、本机时光机快照与云端加密同步全程同行）**、ZIP 混合包（可选 `.enc.zip` AES-256-GCM 加密）与八大格式含图双向导入导出（JSON、DOC、DOCX、XLSX、CSV、Markdown、TXT、HTML，文件名自动带本地年月日时分秒）、AI智能辅助辨证、纯离线PWA原生体验、**移动端底部五等分悬浮导航栏与彻底消除横向滑块**，以及全平台多端架构支持（根目录 React 19 + Vite 全功能 Web/AI Studio 预览端、**`frontend-vue3-tauri/` Vue3 + Vite + Tauri 2 桌面端工程**、**`taro-vue3-miniapp/` 独立 Taro Vue3 一份代码输出微信小程序 + H5 工程**、GitHub Pages `gh-pages` 分支、Cloudflare Pages、Vercel、Netlify、Linux 独立服务器、虚拟主机、**Windows x32/x64 原生 NSIS `.exe` 与 `.msi` 安装包 + 便携压缩包**及 Android 原生 APK）。

---

## 🧱 零、所采用的技术栈（更改前 vs 更改后完整对比）

为了方便零基础小白与二次开发者一眼看清本项目 **`v1.0.0` → `v2.0.0`** 的完整架构升级脉络，下表对比了**更改之前**与**更改之后**每一层的技术选型与升级收益：

| 技术层面 | 更改之前（v1.0.0 架构） | 更改之后（v2.0.0 当前架构） | 升级收益与说明 |
| :--- | :--- | :--- | :--- |
| **Web 前端与在线预览** | React 19 + TypeScript + Vite + Tailwind CSS v4（`min-h-screen`，固定居中卡片弹窗 `max-w-2xl/4xl`） | **React 19 + TypeScript + Vite 8 + Tailwind CSS v4**（`min-h-[100dvh]` + 全部 9 大主模态窗口 `100dvh` 贴合实际设备窗口全屏自适应，副标题同步升级为 `SQLite + 哈希去重存储 · AI智能辨证`） | 手机、安卓 WebView、平板与电脑桌面端窗口完全自适应，彻底避免底部被地址栏裁切 |
| **桌面端前端 / 原生壳** | 仅提供便携 `.zip` 静态包（双击 `.bat` 拉起 `npx serve`） | **Tauri 2（Rust）原生桌面端 + 独立 `frontend-vue3-tauri/`（Vue 3 + Vite 6 + Tailwind v4）工程**（与 React 预览端并行共存，手动 CI 可选 `react` / `vue3`） | 真正具备原生桌面窗口、系统目录直存与离线 SQLite v2，摆脱对浏览器或 Node 环境的依赖 |
| **微信小程序 + H5 端** | 无独立小程序工程（仅在网页端做微信 UA 嗅探降级） | **独立 `taro-vue3-miniapp/`（Taro 3.6 + Vue 3 + TypeScript + Sass）**：一份代码同时输出微信小程序（`dist/`）与相对路径 hash 路由 H5（`dist-h5/`） | 无需维护两套移动端代码；图片落盘 `wx.env.USER_DATA_PATH/assets/`，H5 兼容任意二级子目录 |
| **Android 移动端** | Capacitor 9 + Gradle + 原生 OkHttp `WebDavHttpPlugin` | **Capacitor 9（固定正式签名 APK + OkHttp `WebDavHttpPlugin`）+ Tauri 2 Mobile 原生 SQLite 适配（`adapter-sqlite-capacitor.ts` / `adapter-sqlite-tauri.ts`）** | 双通道兼容，App 私有沙盒目录存储免外置存储权限且不泄漏 |
| **本地数据库与架构** | 浏览器单一 IndexedDB（图片 Base64 直接塞进记录行内） | **统一 `storageApi` 跨平台存储层 + SQLite v2（`PRAGMA user_version = 2` 幂等迁移）**：PC/Android Tauri 用 Rust `rusqlite`（`app.db`），Web/H5 用 `@sqlite.org/sqlite-wasm`（Web Worker + 零 COOP/COEP `installOpfsSAHPoolVfs`）+ OPFS，小程序用 `wx-miniprogram` 沙盒，旧环境自动降级 IndexedDB | 结构化索引与媒体二进制彻底分离（新增 `assets` 表与 `thumb_hash`/`file_size`/`remote_url`），旧 IndexedDB 非破坏性保留作双保险 |
| **图片与媒体处理** | 各表单分散压缩（Canvas 1400px JPEG），重复上传重复存 Base64 | **统一 `mediaProcessor.ts` 管线**：Canvas 等比压缩至 `≤1920px` WebP/JPEG（q=0.85）+ `≤320px` 缩略图（q=0.72），压缩后计算 `SHA-256` 哈希去重落盘 `assets/<hash>.<ext>`，并经 `sniffMimeFromBytes` 魔数校验真实格式 | 体积更小、清晰度更高、相同图片只存一份，杜绝后缀伪造与内存暴涨 |
| **备份导出与加密** | 本地八大格式导出（JSON / TXT / MD / DOC / DOCX / XLSX / CSV / HTML），合并/覆盖两种导入模式 | **保留八大格式 + 新增 SQLite 混合 ZIP 包（`app.db + assets/* + manifest.json`）与可选 AES-256-GCM 加密 `.enc.zip`（PBKDF2 100k）**；导入新增**「保留本机跳过重复」**第三种冲突策略与缺失媒体审计（`missingAssetCount`）；PC Tauri 新增 `export_save_to_user_dir` 直存 `下载/沐源医话/` | 换机归档更安全、大容量含图恢复更快，防止加密包泄露与重复数据误覆盖 |
| **云端加密同步** | WebDAV / S3 + AES-256-GCM，主要依赖时间戳 LWW 合并与整包 JSON 上传（`muyuan-sync-bundle.json`） | **哈希优先内容指纹比对**（忽略设备时钟误差）+ **`assets/<hash>.<ext>` 增量去重上传与 `muyuan-assets-manifest.json`**（保留内联 JSON 包 `muyuan-ehr-sync(.enc).json` 作降级兜底）+ 双独立方剂开关 + 本机 15 份时光机快照 | 不怕多设备系统时间不一致，重复图片无需反复上传 |
| **后端与 AI 代理** | Express 4（`server.ts`）+ `@google/genai` + 多模型 OpenAI 兼容网关 | **沿用 Express 4 + `tsx` 全栈代理**（`/api/ai/analyze-case`、`/api/ai/chat`），所有 API Key 仅存本机 `localStorage` | 隐私密钥绝不上云、绝不写入导出备份文件 |
| **CI/CD 与安装包构建** | GitHub Actions 推送 `gh-pages` + 仅打包 Windows 便携 `.zip` + Android APK | **GitHub Actions 新增 `build-windows-tauri-installers` 矩阵流水线**，并行构建 **`x86_64-pc-windows-msvc`（x64）** 与 **`i686-pc-windows-msvc`（x32）** 原生 **NSIS `-setup.exe` 与 `.msi` 安装包**（自动同步 `tauri.conf.json` 版本号），保留便携 `.zip`、Android APK 与 `gh-pages` 部署 | 真正实现 Web + 桌面原生安装包（x32/x64）+ 安卓 APK 一键自动构建发布 |
| **文档与 PDF 生成** | 手写固定中文字体路径生成 PDF（易报 `ENOENT`） | **Markdown / HTML / PDF 三版联动 + `scripts/generate_pdf.cjs` 多字体候选自动探测**（`arphic` / `NotoSansCJK` / `wqy-zenhei` / `unifont.otf`），同步输出至根目录与 `public/` | 任意 Linux / 容器环境都能稳定产出无乱码中文操作手册 |

---

## 📂 一、项目文件结构与功能白皮书（小白保姆级学得会教程）

为了让完全没有编程背景的中医师、技术小白或二次开发人员能够一眼读懂整个项目，以下是本项目中**每一个文件与文件夹**的功能、作用及设计逻辑的详细拆解：

```text
/
├── 沐源医话操作手册说明书.md     # 【全平台操作手册 Markdown 版】零基础保姆级完整教程（含 Web/Windows/Android 安装、坚果云/Alist/NAS WebDAV 与 S3 云同步、8 大格式与云端 JSON 备份恢复、AI API 秘钥本地配置、使用注意事项及 App 更新数据安全）。
├── 沐源医话操作手册说明书.html    # 【离线网页版操作手册】独立医学排版网页（同步镜像于 public/），支持双击直接在浏览器阅读，自带一键“打印 / 存为 PDF”与下载 Markdown 按钮。
├── 沐源医话操作手册说明书.pdf     # 【标准 A4 排版官方 PDF 说明书】自动匹配开源中文字体编译生成（同步镜像于 public/），可直接传输打印。
├── data/                         # 【中医经典名方原始与合并数据集】存放 8 份《伤寒论》《金匮要略》原始资料，以及清洗去重合并后的总文件 `伤寒论与金匮要略经典方剂合集.json`（含 257 首纯正经方：方名、分类、主治与方歌、组成与剂量、原方/现代折算、煎服法、禁忌、仲景原文）。
├── scripts/
│   ├── generate_pdf.cjs          # 【官方 PDF 说明书编译脚本】基于 pdfkit 自动检测系统开源中文字体（`arphic` / `NotoSansCJK` / `wqy-zenhei` / `unifont.otf`），自动编译并同步输出根目录与 `public/` 下的《沐源医话操作手册说明书.pdf》。
│   └── merge_all_formulas.py     # 【经典方剂去重清洗合并脚本】自动解析 /data 下 8 份《伤寒论》《金匮要略》原始 JSON，统一异体字与别名、合并补充字段、按原方提取药味剂量并生成总 JSON 与前端库 `src/data/classicFormulas.json`。
├── .github/
│   └── workflows/
│       └── deploy.yml            # 【GitHub Actions 自动化流水线】CI/CD 构建脚本：代码推送到 main/master 分支时，自动递增版本号并生成升级日志，①先打包相对路径前端产物推送至 `gh-pages` 分支部署网页端；②通过矩阵构建 **Windows x64 (`x86_64-pc-windows-msvc`) 与 Windows x32 (`i686-pc-windows-msvc`) 原生 Tauri 安装包（NSIS `-setup.exe` + `.msi`）**（手动触发时支持可选 `react`/`vue3` 前端工程）；③打包 Windows x32/x64 便携压缩包（含图标与一键启动脚本）；④打包注入原生图标、`WebDavHttpPlugin`、固定正式签名与 Maven 镜像防 429 重试的 Android APK，全部自动发布到 GitHub Releases。
├── assets/
│   └── android/
│       └── mipmap-*/             # 【Android 原生应用桌面图标集】48px–192px（mdpi 到 xxxhdpi）五套标准分辨率的“沐源医话”翡翠金葫芦草药桌面图标（ic_launcher.png / ic_launcher_round.png / ic_launcher_foreground.png），在 CI 编译 APK 时自动写入安卓工程。
├── src-tauri/                    # 【Tauri 2 跨平台原生桌面与安卓移动端工程目录】
│   ├── Cargo.toml                # 【Rust 依赖清单】声明 `tauri 2`、`rusqlite`（内嵌原生 SQLite）、`sha2`、`zip`、`base64`、`serde_json` 与 `fs`/`http`/`dialog` 插件。
│   ├── build.rs                  # 【Tauri 构建脚本】编译期调用 `tauri_build::build()` 生成 Windows 资源、图标清单与权限能力绑定。
│   ├── tauri.conf.json           # 【Tauri 应用主配置】配置窗口尺寸、产品名称 `沐源医话`、包名 `com.tcm.clinic.ehr` 与前端构建目录 `../dist`（可切换至 `../frontend-vue3-tauri/dist`）。
│   ├── icons/                    # 【Tauri 多平台原生图标集】`icon.ico`、`icon.png`、`32x32.png`、`128x128.png`、`128x128@2x.png`，供 Windows 安装包与窗口图标使用。
│   ├── capabilities/default.json # 【Tauri 权限能力声明】授权窗口执行本地 SQLite Commands、`$APPDATA`/`$DOCUMENT`/`$DOWNLOAD`/`$APPCACHE` 文件访问及免跨域 HTTP 请求。
│   └── src/
│       ├── main.rs               # 【Desktop 桌面入口】Windows/macOS/Linux 桌面端启动入口，调用 `lib::run()`。
│       └── lib.rs                # 【Rust 原生 SQLite v2 + SHA-256 资产命令引擎】兼容 PC 桌面与 Android Tauri Mobile：维护 `SCHEMA_VERSION = 2`（`assets` 索引表 + `thumb_hash`/`file_size`/`remote_url` 幂等迁移）；提供 `storage_init`、`storage_query`、`storage_exec`、`storage_run_batch`、`storage_save_asset`（魔数 MIME 探测 + SHA-256 去重）、`storage_read_asset`、`storage_delete_asset`、`storage_list_assets`、`storage_export_zip`、`storage_import_zip`（自动迁移与缺失审计）及 `export_save_to_user_dir`（导出文件直存 `下载/沐源医话/` 或 `文档/沐源医话/`）。
├── frontend-vue3-tauri/          # 【Vue 3 + Vite + Tauri 2 前端独立工程】复用根目录 `src-tauri/` 原生 SQLite v2 命令，与根目录 React 预览版并行共存互不干扰
│   ├── package.json              # 【Vue3 前端依赖清单】声明 `vue 3`、`@tauri-apps/api`、`@vitejs/plugin-vue` 与 `tailwindcss v4`。
│   ├── vite.config.ts            # 【Vue3 Vite 构建配置】配置 `base: './'` 相对路径、Tailwind v4 插件与 1420 端口开发服务。
│   ├── tsconfig.json             # 【Vue3 TS 配置】覆盖 `src/**/*.ts` 与 `src/**/*.vue`。
│   ├── index.html                # 【Vue3 单页入口 HTML】移动端 viewport 适配并挂载 `/src/main.ts`。
│   ├── README.md                 # 【Vue3 + Tauri 使用说明】介绍本地启动及切换 `src-tauri/tauri.conf.json` 打包步骤。
│   └── src/
│       ├── main.ts               # 【Vue3 入口】初始化应用并加载全局样式。
│       ├── style.css             # 【Vue3 全局样式】引入 Tailwind v4 并隐藏右侧/底部视觉滚动条。
│       ├── storageApi.ts         # 【Vue3 + Tauri 统一存储桥接】原生壳内直调 Rust `storage_*` 与 `export_save_to_user_dir`，纯浏览器自动降级 `localStorage`。
│       └── App.vue               # 【Vue3 工作台主页面】实现患者建档、实时检索、SQLite 状态查看与 Tauri 原生 JSON 导出。
├── taro-vue3-miniapp/            # 【Taro 3.6 + Vue 3 独立跨端工程：一份代码输出微信小程序 + H5】
│   ├── package.json              # 【Taro 依赖与脚本】内置 `dev:weapp` / `build:weapp` / `dev:h5` / `build:h5` 四条命令。
│   ├── project.config.json       # 【微信开发者工具配置】指向 `dist/` 编译产物（上线前替换 `touristappid` 为正式 AppID）。
│   ├── tsconfig.json             # 【Taro TS 配置】配置 `@/*` 别名与源码范围。
│   ├── babel.config.js           # 【Babel 转译配置】启用 `babel-preset-taro`（`framework: 'vue3'`）。
│   ├── README.md                 # 【小程序与 H5 双端上手说明】小白可照着导入微信开发者工具或构建 H5。
│   ├── config/
│   │   ├── index.ts              # 【Taro 核心双端配置】小程序输出 `dist/`，H5 输出 `dist-h5/` 并启用 `publicPath: './'` 相对路径与 `hash` 路由。
│   │   ├── dev.ts                # 【开发环境配置】控制开发日志与调试输出。
│   │   └── prod.ts               # 【生产环境配置】控制打包压缩与生产优化。
│   └── src/
│       ├── index.html            # 【Taro H5 入口 HTML】适配移动端安全区与全面屏 `viewport-fit=cover`。
│       ├── app.ts                # 【Taro Vue3 根实例】挂载小程序与 H5 生命周期入口。
│       ├── app.config.ts         # 【Taro 全局页面与底部 TabBar 配置】注册档案检索、开方看诊、经典方剂、备份同步 4 个页面。
│       ├── app.scss              # 【Taro 全局翡翠主题样式】基于 `rpx` 自适应不同手机屏幕宽度。
│       ├── types/ehr.ts          # 【小程序与 H5 共享类型】与主项目一致的患者、医案、方剂与备份包数据结构。
│       ├── utils/storage.ts      # 【跨端沙盒存储层】小程序写入 `wx.env.USER_DATA_PATH/assets/` + `FileSystemManager`，H5 自动降级 `localStorage`，支持 JSON 备份导入导出。
│       └── pages/
│           ├── index/            # 【档案检索与快速建档页】`index.vue` + `index.config.ts`。
│           ├── consult/          # 【开方看诊录入页】`index.vue` + `index.config.ts`（图片在上/文字在下、拍照选图存 `assets/`、独立患者备注）。
│           ├── formulas/         # 【经典方剂与自拟方页】`index.vue` + `index.config.ts`（预览经方并支持新增自拟方）。
│           └── backup/           # 【存储统计与 JSON 备份页】`index.vue` + `index.config.ts`（查看存储引擎与剪贴板导出/恢复）。
├── capacitor.config.json         # 【移动端跨平台配置文件】Capacitor 原生打包配置，指定应用包名（com.tcm.clinic.ehr）、应用名（沐源医话）及将 dist 构建产物打包为 Android 原生 APK 的映射规则。
├── .env.example                  # 【环境变量模板文件】记录大模型辅助接口密钥配置（如 GEMINI_API_KEY），供开启 AI 智能辨证分析时参考。
├── .gitignore                    # 【Git 版本控制忽略清单】配置提交代码时自动忽略 node_modules、dist、.env 及私钥文件（切勿提交 *.jks）。
├── LICENSE                       # 【非商业使用许可协议】保留著作权人全部商业权利，允许个人学习与非营利自用，禁止未经授权的商业使用。
├── server.ts                     # 【全栈 Express 后端与 AI 代理服务】在开发环境挂载 Vite 中间件，在生产环境托管 dist/ 并提供 `/api/ai/analyze-case` 与 `/api/ai/chat` 多模型安全代理接口（API Key 仅走服务端/本地配置）。
├── index.html                    # 【单页面入口 HTML 文件】定义页面标题、视口缩放适配、多端图标（./favicon.ico、./favicon-32x32.png、./apple-touch-icon.png）、PWA 清单（./manifest.webmanifest）、分享预览大图（./app-banner.jpg）及 React 挂载根节点（<div id="root">）。
├── metadata.json                 # 【平台应用元数据声明】记录应用在 AI Studio 平台中的名称、描述以及声明大模型服务器调用权限。
├── package.json                  # 【项目依赖与脚本管理文件】声明核心依赖库（React 19、Tailwind CSS、@tauri-apps/api、Capacitor、@sqlite.org/sqlite-wasm、Lucide 图标库、Google GenAI、xlsx、docx、jszip 等）、许可声明（`SEE LICENSE IN LICENSE`）及 `dev` / `build` / `start` / `lint` 脚本。
├── bun.lock                      # 【依赖版本锁定文件】锁定安装包的精确版本，确保不同电脑或云端流水线装出的依赖一致不出错。
├── tsconfig.json                 # 【TypeScript 编译器配置】定义代码强类型检查规则、ESNext 编译目标及 `@/*` 路径别名映射。
├── vite.config.ts                # 【Vite 现代构建配置】核心配置了 `base: './'` 相对路径、`worker: { format: 'es' }` 以及 `optimizeDeps.exclude: ['@sqlite.org/sqlite-wasm']`，确保在 GitHub Pages 二级子目录或任意服务器部署时，Web Worker 与 `sqlite3.wasm` 二进制文件绝不会出现 404 错误。
├── public/                       # 【原生静态公共资源目录】包含浏览器 Favicon（`favicon.ico`、`favicon-32x32.png`）、iOS 桌面图标（`apple-touch-icon.png`）、PWA 桌面应用图标（`icon-192.png`、`icon-512.png`）、PWA 配置文件（`manifest.webmanifest`）、分享封面图（`app-banner.jpg`）及同步存放的操作手册副本。
└── src/                          # 【源代码核心目录】
    ├── assets/images/            # 【应用内嵌视觉资源目录】存放高清“沐源医话”品牌 Logo 图标与中医工作台横幅插画，由 Vite 自动打包压缩进前端产物。
    ├── data/
    │   └── classicFormulas.json  # 【经典方剂结构化总库】由 `merge_all_formulas.py` 自动清洗去重生成的 257 首《伤寒论》《金匮要略》全量结构化 JSON（直接供前端打包使用）。
    ├── App.tsx                   # 【全局根组件与状态中枢】统筹管理患者数据状态（patients）、医案状态（visits）、自拟/导入方剂状态（customFormulas）、统一存储引擎水合与自动持久化、旧版 IndexedDB → SQLite 升级进度条与 `beforeunload` 防关闭拦截、视图切换（检索页/看诊表单页）及全局弹窗（新建患者、历史医案、经典方库、备份导出、云同步、AI 助手与设置、三端说明书）。
    ├── main.tsx                  # 【React 渲染入口文件】引入全局样式并使用 ReactDOM 将根组件 App 挂载至 index.html 的 root 节点。
    ├── index.css                 # 【全局样式核心表】引入 Tailwind CSS 样式引擎，配置隐藏视觉滚动条（无右侧/底部滑块）以及完整 A4 多页 `@media print` 病历打印样式。
    ├── types.ts                  # 【TypeScript 数据模型定义】严谨定义 Patient（患者档案）、VisitRecord（医案记录、`advice` 患者备注与分区图片 `sectionImages`）、Herb（中药药味克数）、FormulaTemplate（含原方剂量 `rawDosage`、现代折算 `modernDosage`、原文 `originalText`、自拟标记 `isCustom`、图片数组 `images` 及时间戳）、TombstoneRecord（支持 `patient` / `visit` / `formula` 删除墓碑）、CloudSyncConfig（含 `syncExportCustomFormulas` 与 `syncImportCustomFormulas` 独立开关）与 LocalSnapshot（含 `formulaCount`）。
    ├── mockData.ts               # 【开箱即用初始数据与全量方剂入口】内置全新虚构演示档案（林清远、周明轩、陈舒宁等）与按时间顺排的新版三段式示例医案（`v-1`～`v-4`），并全量导入 `src/data/classicFormulas.json` 与高频临床名方组成 262 首完整经典方剂库。
    ├── utils/                    # 【工具函数模块】
    │   ├── aiApiConfig.ts        # 【多模型 AI 接口本地配置管理】管理 Google Gemini、DeepSeek、硅基流动、通义千问及自定义 OpenAI 兼容网关配置，所有 API Key 严格保存在本地 `localStorage`，绝不上云、绝不写入导出备份。
    │   ├── formulaImport.ts      # 【自拟方与导入方剂解析工具】提供 UTF-8 / GB18030 自动解码、委托 `mediaProcessor.ts` 压缩并哈希去重方剂图片、药味剂量智能拆解、方剂格式化插入处方文本，以及多格式导入解析。
    │   ├── mediaProcessor.ts     # 【统一图片压缩与缩略图管线】前端 Canvas 等比压缩至 `≤1920px` WebP/JPEG（q=0.85）并同步生成 `≤320px` 缩略图（q=0.72），对压缩后二进制计算 `SHA-256` 提前调用 `storageApi.saveAsset` 去重落盘。
    │   ├── hashUtil.ts           # 【SHA-256 指纹、魔数 MIME 探测与 E2EE 工具】基于 WebCrypto 计算媒体 `SHA-256`、`sniffMimeFromBytes` 文件头魔数识别真实格式，并提供 `PBKDF2 100k + AES-256-GCM` 二进制包加密/解密（支撑 `.enc.zip`）。
    │   ├── opfsUtil.ts           # 【OPFS 浏览器私有文件系统与微信嗅探】检测浏览器 OPFS 支持并自动将微信内置浏览器（`MicroMessenger`）安全降级为 IndexedDB，管理浏览器沙盒 `/muyuan_ehr/assets/<sha256>.<ext>` 独立媒体文件与 `app.db`（兼容读取旧 `muyuan.db`）持久化。
    │   ├── storageAdapter.ts     # 【底层平台存储引擎调度 (`IStorageAdapter`)】启动时按运行环境动态按需加载最佳引擎：**Tauri PC / Android Tauri Mobile** 用原生 SQLite、**Web / H5** 用 `sqlite-wasm + OPFS`、**Capacitor Android** 用 `sqlite-capacitor`、**微信小程序**用 `wx-miniprogram`、**老旧浏览器/微信 WebView** 自动平滑降级 `indexeddb`。
    │   ├── storageApi.ts         # 【统一跨平台存储接口 `storageApi`】面向全应用暴露标准化异步 API（患者/医案/方剂 CRUD、图片/视频 `saveAsset`/`getAssetBlob`、云同步配置与日志、本机快照、统计与 `exportZipBundle`/`importZipBundle`），彻底隔离各平台实现差异。
    │   ├── sqliteWorker.ts       # 【SQLite-Wasm Dedicated Worker 引擎】在 Web 独立后台线程运行 `@sqlite.org/sqlite-wasm` 不阻塞 UI 渲染，优先启用无需 COOP/COEP 响应头的 `installOpfsSAHPoolVfs`，内置 `SCHEMA_VERSION = 2`（`assets` 索引表 + `thumb_hash`/`file_size`/`remote_url` 幂等迁移），图片/视频仅存哈希绝不塞入 Base64。
    │   ├── sqliteAdapterCore.ts  # 【Web/Capacitor SQLite 共用内核】封装原子事务保存、魔数 MIME 校验、`assets` 表写入、缺失媒体审计（`missingAssetCount`）与孤儿文件垃圾回收，并实现含真实 `app.db` + `assets/` + `manifest.json` 的 ZIP 混合包导出及校验导入。
    │   ├── adapter-sqlite-tauri.ts # 【PC & 安卓 Tauri 原生 SQLite 适配器】通过 `@tauri-apps/api/core` 的 `invoke` 调用 Rust `#[tauri::command]` 直接操作原生 `rusqlite` 数据库（`app.db`）与本地/安卓 App 私有目录 `assets/`（图片与视频 SHA-256 命名），零 Web Worker 开销且由 Rust 原生直接打包/校验 ZIP 恢复包。
    │   ├── adapter-sqlite-web.ts # 【Web 端 SQLite-Wasm + OPFS 适配器】将 `SqliteAdapterCore` 与浏览器 `OPFS` 独立媒体目录对接。
    │   ├── adapter-sqlite-capacitor.ts # 【Capacitor 安卓备用适配器】通过 `@capacitor/filesystem` 将 `app.db` 存于 `Directory.Data/muyuan_db/`，并将去重媒体存于 `Directory.Data/muyuan_assets/`。
    │   ├── adapter-wx-miniprogram.ts # 【微信小程序沙盒适配器】在小程序运行时通过 `wx.env.USER_DATA_PATH/assets` + `FileSystemManager` 落盘媒体，结合 `wx.getStorageSync/setStorageSync` 维护结构化索引。
    │   ├── adapter-indexeddb.ts  # 【IndexedDB 兼容降级适配器】供微信内置浏览器与不支持 OPFS 的环境安全兜底运行，并同样支持魔数 MIME 识别、缺失媒体审计、ZIP 混合包与全部云同步功能。
    │   ├── migrate-indexed-to-sqlite.ts # 【非破坏性 IndexedDB → SQLite 迁移工具】启动发现 SQLite 为空且旧版 `muyuan_ehr_db_v2` 有数据时，在原子事务内拆分结构化病历与去重图片二进制迁入 SQLite，**绝不自动删除旧 IndexedDB** 直至用户在存储中心手动确认释放。
    │   ├── storageEngine.ts      # 【存储兼容门面 (Facade)】统一导出 `storageApi` 并向下兼容原有具名辅助函数，无缝衔接既有业务模块。
    │   ├── cloudSync.ts          # 【多协议云端加密同步引擎】优先比对去时间戳的内容哈希指纹，增量去重上传独立媒体至 `assets/<hash>.<ext>` 并更新 `muyuan-assets-manifest.json`（保留内联 JSON 包作降级兜底）；内置 WebDAV（坚果云/Alist/Nextcloud/NAS）与 S3/MinIO/R2/OSS（纯 WebCrypto AWS SigV4 签名）、AES-256-GCM 端到端加密、双独立开关及安卓原生 OkHttp `WebDavHttp` 通道。
    │   └── exportImport.ts       # 【全格式含图导入导出引擎】封装 **SQLite 混合 ZIP 包（可选 AES-256-GCM `.enc.zip`）** 及八大格式双向解析与生成；PC Tauri 端调用 `export_save_to_user_dir` 直存 `下载/沐源医话/` 或 `文档/沐源医话/`，安卓端写入 `Documents/沐源医话/` 并联动原生系统分享。
    └── components/               # 【业务组件库】
        ├── Navbar.tsx            # 【顶部桌面导航栏】展示品牌 Logo 图片、“沐源医话”名称与自动版本号徽章、在案患者统计、AI 助手、方剂库、导入导出、云同步直达入口与“说明书”按钮（手机端精简保持一行完整显示）。
        ├── MobileBottomNav.tsx   # 【移动端底部常驻导航栏】专为手机触屏与单手拇指操作设计，采用五等分底部对齐网格，“开方看诊”圆形按钮上移浮出且文字齐平不截断，包含“检索档案”、“新建患者”、“开方看诊”、“经典方剂”、“多端备份”。
        ├── PatientSearch.tsx     # 【首页患者检索工作台】顶部融合中医数字诊室插画横幅，支持姓名、拼音首字母、手机号、标签秒级检索；下方采用仿微信通讯录简洁 UI，仅展示患者头像图片与姓名，点击直达完整医案。
        ├── ConsultationForm.tsx  # 【新版看诊与方剂录入表单】支持表单内随手新增患者不丢草稿；采用精简结构——“诊疗记录”（图片导入在上、文字输入在下）、“处方用药与医嘱”（顶部内置实时方剂搜索框并标示 `自拟/导入` 与图片数徽章、提供「导入方剂/自拟方」「图片存方」与「全部经方库」快捷入口）以及独立“患者备注栏”（记录遗漏事项、服药注意事项、忌口与复诊提醒），内置前端高清自动压缩、点击图片全屏放大预览、删除图片二次确认弹窗，并集成后端代理 AI 辨证参考。
        ├── ImportProgressBanner.tsx # 【统一导入状态与实时进度条组件】贯穿多格式备份导入、方剂导入、数据库无损迁移与云端/快照恢复入口，实时呈现「开始导入 → 读取解析 → 正在导入 → 导入成功 / 导入失败」四阶段步骤条、动态百分比进度与详细数量/报错说明，并在导入期间防重复误触。
        ├── FormulaImportModal.tsx# 【方剂与自拟方导入弹窗】三标签交互界面：① `TXT / JSON 导入`（多选文件自动解码、粘贴文本实时解析预览）；② `图片 / 拍照存方`（多图上传、手机后置摄像头直拍、元信息录入与全屏灯箱预览）；③ `手动自拟方`（结构化录入方名/分类/来源/组成/主治/煎服法/禁忌与附图）；内置实时导入进度状态条，支持勾选“保存后同时插入当前处方栏”。
        ├── ConfirmModal.tsx      # 【全局高危删除确认弹窗】替代原生 `window.confirm`（避免 iframe/APK 中被拦截），在删除患者、医案记录、自拟/导入方剂、诊疗图片、本机快照、清空日志或释放旧版 IndexedDB 时统一弹出优雅确认对话框。
        ├── NewPatientModal.tsx   # 【新建患者档案弹窗】收集患者姓名、性别、年龄、手机号、临床标签、药物过敏史与住址，自动写入本地建档日期并支持自定义保存按钮文案。
        ├── PatientHistoryModal.tsx # 【历史医案时间轴弹窗】按就诊时间倒序回溯历次看诊过程；卡片顶部统一样式展示就诊类型、时间与顺排编号（`V001`、`V002`…，悬停可查原始 ID），并与上方患者档案卡片按钮风格对齐；详情内与录入页保持一致（诊疗图片在上、文字在下，独立显示「患者备注」卡片）；支持修改、安全删除、图片灯箱放大、A4 打印与单患者八大格式含图导出（内设勾选框按需附带自拟/导入方剂与图片）。
        ├── FormulaLibraryModal.tsx # 【经典方剂参考库弹窗】内置全部 262 首清洗合并后的《伤寒论》《金匮要略》及临床名方，并实时合并展示用户导入/自拟方剂；支持「自拟/导入」专属筛选与实时数量统计、顶栏一键「导入方剂」、图片缩略图网格与点击全屏灯箱放大、仲景原文展开、使用禁忌、一键复制方剂以及仅针对自拟/导入方剂的安全删除确认。
        ├── AIAssistantModal.tsx  # 【智能中医助手对话弹窗】支持临床问答与方证讨论，调用后端 `/api/ai/chat` 代理并使用当前选中的本地模型配置，已针对手机端顶栏换行与触控进行适配。
        ├── AiSettingsModal.tsx   # 【多模型 AI 接口设置弹窗】支持添加、编辑、切换与删除多组 AI 模型配置（Gemini / DeepSeek / 硅基流动 / 通义千问 / 自定义 OpenAI 兼容网关），已针对移动端单列排版优化。
        ├── BackupRestoreModal.tsx  # 【数据备份与多格式导入导出弹窗】支持一键导出与导入 **ZIP 混合包（真实 `app.db` + `assets/*` 去重图片/视频）** 及 JSON、DOC、DOCX、XLSX、CSV、Markdown (.md)、TXT 与 HTML 八大格式；内置实时导入进度条与四阶段状态反馈、ZIP 媒体 SHA-256 校验统计；导出区与导入区均内置独立复选框自由控制自拟方剂与图片是否同行。
        ├── CloudSyncModal.tsx    # 【本地存储与云端加密同步中心】展示当前本地底层引擎（`SQLite-Wasm + OPFS` / `SQLite + 安卓私有目录` / `IndexedDB`）、`assets/` 独立图片文件数及去重节省统计、旧版 IndexedDB 安全手动释放按钮，以及 WebDAV / S3 / MinIO / R2 配置、AES-256-GCM 端到端加密、双向增量同步、15 份本机时光机快照与完整同步日志审计。
        └── DeploymentGuideModal.tsx# 【三端软件使用说明书与多端部署指南弹窗】顶部嵌显品牌 Logo，分标签图文详解“软件操作说明书”、“Web 网页端”、“Windows 电脑端（x32/x64）”及“Android 安卓端”的安装、离线运行、原生导出、云同步与防丢备份步骤，并内置 HTML/PDF/MD 官方说明书直达下载。
```

> 💡 **小白速查表：如果我想改某个地方，应该打开哪个文件？**
> - 想改顶部标题或右上角按钮 → `src/components/Navbar.tsx`
> - 想改手机底部 5 个导航按钮 → `src/components/MobileBottomNav.tsx`
> - 想改四诊录入项、图片放大预览或方剂加减 → `src/components/ConsultationForm.tsx`
> - 想改自拟方/TXT/JSON/图片导入界面 → `src/components/FormulaImportModal.tsx` 与 `src/utils/formulaImport.ts`
> - 想增补或重新清洗《伤寒论》《金匮要略》经典方剂 → 修改 `data/` 并运行 `python3 scripts/merge_all_formulas.py`
> - 想改方剂参考库检索/筛选界面 → `src/components/FormulaLibraryModal.tsx`
> - 想改删除确认弹窗样式 → `src/components/ConfirmModal.tsx`
> - 想改预置的演示患者或补充临床名方 → `src/mockData.ts`
> - 想改导出 ZIP / 加密 `.enc.zip` / Excel / Word / JSON / HTML 的格式或桌面原生导出 → `src/utils/exportImport.ts`（及 `src-tauri/src/lib.rs` 的 `export_save_to_user_dir`）
> - 想改统一 `storageApi`、图片压缩与缩略图管线、Tauri PC/安卓原生 SQLite 命令、Web SQLite/OPFS、微信小程序沙盒或哈希优先云同步 → `src/utils/storageApi.ts`、`src/utils/mediaProcessor.ts`、`src/utils/adapter-wx-miniprogram.ts`、`src-tauri/src/lib.rs`、`src/utils/adapter-sqlite-tauri.ts`、`src/utils/storageAdapter.ts`、`src/utils/sqliteWorker.ts` 与 `src/utils/cloudSync.ts`
> - 想改打印排版或隐藏屏幕滑块 → `src/index.css` 与 `src/components/PatientHistoryModal.tsx`
> - 想改 Vue3 + Vite + Tauri 桌面端界面 → `frontend-vue3-tauri/src/App.vue` 与 `frontend-vue3-tauri/src/storageApi.ts`
> - 想改微信小程序 + H5 双端（Taro Vue3） → `taro-vue3-miniapp/config/index.ts` 与 `taro-vue3-miniapp/src/pages/`
> - 想改部署子路径或 Windows x32/x64 安装包自动打包 → `vite.config.ts` 与 `.github/workflows/deploy.yml`

---

## 📱 二、移动端（不同设备）深度适配与单页面体验

针对中医师在**小屏手机（320px–375px，如 iPhone SE / 小屏安卓）、主流全面屏手机（390px–430px）、平板电脑（iPad / 安卓平板）以及电脑桌面端**上的临床操作场景，系统进行了专项针对性优化：

1. **电脑端与移动端彻底隐藏视觉滑块 (No Visible Scrollbars)**：
   - 在桌面端及手机端均常会遇到右侧原生粗滚动条或底部横向晃动滑块破坏界面整洁。本项目在 `index.css` 中配置了全局 `overflow-x: hidden !important; max-width: 100vw !important;`，并对全站元素统一设置 `scrollbar-width: none !important;`、`-ms-overflow-style: none !important;` 及 `::-webkit-scrollbar { display: none !important; width: 0px !important; height: 0px !important; }`，在保留鼠标滚轮与手指触控顺畅滚动的同时，**彻底隐藏右侧及底部视觉滑块**。
2. **不同尺寸手机顶栏、全设备窗口自适应模态弹窗**：
   - **顶部导航栏 (`Navbar`)**：版本号已升级至 `v2.0.0`，副标题同步更新为 `SQLite + 哈希去重存储 · AI智能辨证`；在 `< 380px` 超窄屏手机上自动精简徽章前缀仅保留版本号，确保标题、版本号与右上角按钮一行完整展示，绝不截断成省略号。
   - **全部 9 大主模态窗口贴合实际设备窗口大小 (`100dvh`)**：`CloudSyncModal`、`BackupRestoreModal`、`FormulaLibraryModal`、`FormulaImportModal`、`PatientHistoryModal`、`AIAssistantModal`、`AiSettingsModal`、`DeploymentGuideModal`、`NewPatientModal` 均已升级为 `w-full h-[100dvh] max-w-none max-h-[100dvh] rounded-none`（根应用壳同步使用 `min-h-[100dvh]`），无论在 Web 浏览器、安卓 APK、平板还是电脑桌面端都自动撑满实际可视窗口；图片灯箱放大预览统一使用 `dvh` 防止被移动端地址栏遮挡，仅保留极小体积的删除确认弹窗（`ConfirmModal`）居中呈现。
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
| **JSON** | 完整数据备份与设备迁移 | 原生保留所有患者、医案、自定义字段、高清 Base64 图片数组以及 **自拟/导入方剂与方剂图片**（同时支持单独导入纯方剂 JSON），换设备时一键无缝还原。 |
| **DOC** | 传统 Word / WPS 打印归档 | 导出兼容 Word/WPS 的 `.doc` 图文文档，直接在文内嵌显舌苔/检查单照片及自拟/导入方剂（含 `\pict` 图片），并附隐藏无损还原段 `{\*\muyuanjson ...}`。 |
| **DOCX** | 现代标准 Office Word 文档 | 通过 OOXML 原生打包生成 `.docx` 二进制文档，将患者图片与自拟/导入方剂图片（`[自拟方剂]` 段落 + `ImageRun`）真实写入 `word/media/*`；导入时精确还原各次就诊与方剂图片。 |
| **XLSX (Excel)** | 临床科研统计与全量表格备份 | 导出包含 `医案明细`、`患者档案`、`诊疗图片数据`、`自拟与导入方剂`、`方剂图片数据` **五个工作表**；所有图片 Base64 均按 30,000 字符安全分片存储（方剂图按 `方剂ID` 关联），彻底突破 Excel 单元格长度限制。 |
| **CSV** | 通用电子表格交换 | UTF-8 BOM 编码防乱码，完整保留 **拼音**、**患者备注**、分区 Base64 图片与 **0 就诊记录的建档患者**；文末通过 `###MUYUAN_CUSTOM_FORMULAS###` 独立分区保存自拟/导入方剂及方剂图片；导入自动识别 UTF-8 / GB18030 并跳过空行防幽灵患者。 |
| **Markdown (.md)** | 个人知识库与笔记软件 | 内嵌标准 `![诊疗图片](data:image/...)` 与 `![方剂图片](data:image/...)` 语法及 `## 自拟与导入方剂库` 章节，在 Obsidian/Typora 中可直接看图，导入时无损提取图片与结构化数据。 |
| **TXT** | 轻量级纯文本与长期留档 | 输出清晰的 `[诊疗记录]`、`[处方用药与医嘱]`、`[患者备注]`、`[自拟方剂]`、`[FORMULA_IMAGE]:` 段落与分区图片编码，文末附无损 JSON 数据块；**导入已同时兼容旧版（带 `-->`/`<!--`）、新版 TXT 以及删去数据块的纯文本 TXT**，效果与 JSON/MD/XLSX 完全一致。 |
| **HTML** | 独立离线网页病历报告 | 内置医学卡片样式并直接嵌入高清 `<img>` 照片与自拟/导入方剂卡片（含方剂图片），双击浏览器即可看病历与图片，导入时自动解析 `#muyuan-ehr-payload` 数据块。 |

> ✅ **导入性能优化说明**：在「数据备份与多格式导入导出」中选择 `TXT / CSV / JSON / MD / HTML / DOC / DOCX / XLSX` 文件后，系统会直接预解析并在输入框显示简洁摘要（患者数、医案数、方剂数、图片数），不会把几 MB 的图片 Base64 原文塞进文本框，彻底避免手机端浏览器或安卓 App 卡顿；同时仍支持直接粘贴文本解析导入。

### 📌 四-A、自拟方 / 导入方剂（TXT、JSON、图片、手动录入）使用说明
1. **快捷入口**：在看诊页面 **「处方用药与医嘱」** 区域标题栏右侧，点击 **「导入方剂/自拟方」** 或 **「图片存方」** 即可打开导入窗口（也可从顶部 **「经典方剂参考库」** 右上角直接点击 **「导入方剂」**）。
2. **三种录入方式**：
   - **TXT / JSON 导入**：支持多选文件或直接粘贴文本，自动识别单首/数组/包装对象 JSON、带 `[自拟方剂]` / `【方名】` / `---` 分隔的多方 TXT 以及纯文本单方 TXT（自动识别 UTF-8 / GB18030 编码，导入前展示实时预览）。
   - **图片 / 拍照存方**：支持电脑/手机相册多选或手机后置摄像头直拍手写方、验方书页、纸质处方（自动等比压缩并支持点击放大灯箱预览），可补充方名、分类、主治与用药说明。
   - **手动自拟方**：按结构化字段录入方名、分类、来源、组成、主治、煎服法、禁忌及可选附图。
   - 可勾选 **“保存后同时插入当前处方栏”**，保存即填入本次开方区域。
3. **经典方剂参考库统一查看与管理**：所有导入与自拟方剂均永久保存在本地 IndexedDB（`custom_formulas` 表），自动汇入 **「经典方剂参考库」** 顶部，并在看诊页方剂实时搜索框中同步检索（带 **「自拟/导入」** 与图片数量徽章）；参考库内置 **「自拟/导入」** 筛选标签，支持图片放大查看、一键复制及带二次确认弹窗的安全删除（仅自拟/导入方剂可删除，不会误删内置经典经方）。
4. **全链路随行备份与同步（支持精细复选框控制）**：
   - **8 大格式导出/备份（JSON / TXT / MD / DOC / DOCX / XLSX / CSV / HTML）**：在「数据备份与多格式导入导出」的导出区新增 **「方剂导入与自拟方导入的 TXT / JSON 或图片文件也一起导出备份」** 复选框（默认勾选），在「单个患者历史医案 → 导出此患者」菜单内同样提供可选复选框（默认不勾选，需要时一键开启）。
   - **8 大格式导入恢复**：在「数据备份与多格式导入导出」的导入区新增 **「方剂导入与自拟方导入的 TXT / JSON 或图片文件也一起导入」** 复选框（默认勾选）。若取消勾选，系统仅导入患者与医案并完整保留本机现有自拟/导入方剂；若上传的是“纯方剂文件”且未勾选，系统会弹出明确提示防止空导入。
   - **云端同步与本机快照（Cloud Sync & Local Snapshots）**：在「云端同步配置」与「本地存储与快照」两个标签页内均设有独立的 **备份/上传** 与 **同步/拉取/回滚导入** 复选框，可精细决定是否随云端/快照一起备份或还原「导入方剂/自拟方」与「图片存方」（含文字与图片，并记录 `formula:<id>` 删除墓碑防止多端同步幽灵复活）。

---

## 📖 四-B、软件使用说明书（Windows 电脑端 / Android 安卓端 / Web 网页端）

点击软件顶部右上角的 **“说明书”** 按钮，即可在软件内部随时查阅以下全端使用指引：

### 1. Web 网页端与多端图标/PWA 体验
- **在线即开即用**：支持 Chrome、Edge、Safari、Firefox 等主流浏览器打开使用，浏览器标签页与桌面书签均配备高清翡翠金葫芦 Favicon 与品牌横幅封面（`og:image`）。
- **离线 PWA 桌面化**：首次访问后点击浏览器地址栏右侧的 **“安装沐源医话”**（或 iOS Safari 底部分享 → “添加到主屏幕”），即可在桌面生成带专属应用图标的独立窗口，无网络时依然能正常查阅、开方与导出。

### 2. Windows 电脑端（Win10 / Win11 / x32 & x64）使用说明
- **方式一（最推荐）：直接安装 GitHub Releases 原生 Tauri 安装包（`.exe` / `.msi`）**
  1. 前往仓库右侧 **Releases** 下载最新版本：
     - **64位现代电脑**：`muyuan-yihua-v1.0.x-windows-x64-setup.exe` 或 `muyuan-yihua-v1.0.x-windows-x64.msi`；
     - **32位老旧电脑**：`muyuan-yihua-v1.0.x-windows-x32-setup.exe` 或 `muyuan-yihua-v1.0.x-windows-x32.msi`；
  2. 双击安装即享 **Tauri 2 原生 SQLite v2 (`app.db`) + 本地 `assets/` 去重存储**，导出文件自动直存 `下载/沐源医话/` 或 `文档/沐源医话/`，无需依赖浏览器或联网。
- **方式二：浏览器一键安装为 Windows 桌面应用 (PWA)**
  1. 用 Edge 或 Chrome 浏览器打开系统网址；
  2. 点击地址栏右侧 **“安装应用”** 图标并勾选“创建桌面快捷方式”；
  3. 之后双击桌面 **“沐源医话”** 图标即可独立窗口运行，支持 `Ctrl + P` 一键打印病历。
- **方式三：使用 GitHub Releases 便携压缩包（内置专属 `.ico` 图标与一键启动脚本）**
  1. 下载 `muyuan-yihua-v1.0.x-windows-x64-portable.zip`（64位）或 `muyuan-yihua-v1.0.x-windows-x32-portable.zip`（32位）；
  2. 解压至本地磁盘或随身 U 盘，包内已自带品牌图标 `muyuan-yihua.ico` 与 **`启动沐源医话.bat`**（支持双击一键拉起本地静态服务），可在完全断网的诊室电脑中运行。
- **安全提醒**：切勿使用清理软件随意清除浏览器站点存储；建议定期点击“数据备份”导出 JSON 或加密 `.enc.zip` 归档。

### 3. Android 安卓端（手机 / 平板）使用说明
- **安装方式**：在 GitHub Releases 下载最新版的 `muyuan-yihua-v1.0.x-android.apk` 安装到安卓设备（手机桌面自动显示 **“沐源医话”翡翠金葫芦原生图标**），或用手机浏览器点击“添加到主屏幕”。
- **单手临床操作（微信风格档案 + 三段式图文看诊）**：
  1. **首页微信风简洁列表**：首页仅展示患者头像照片与姓名，一目了然；点击患者即可查看历次时间轴与八大格式导出。
  2. **手机底部 5 项快捷按钮**：**检索档案**（自动回到首页并聚焦搜索框）、**新建患者**、**开方看诊**（中心大圆钮）、**经典方剂**、**多端备份**。
  3. **三段式自由图文混排**：看诊页“四诊与病情”、“舌苔照片 / 患者面象 / 病情 / 医院化验单 / 检查报告图片”、“处方与医嘱”三大区域均支持同时录入文字与**批量多选上传图片 / 现场拍照**（自动高清压缩并存入大容量 IndexedDB）。
  4. **APK 原生八大格式导出与系统分享**：点击导出 `JSON / TXT / MD / DOC / DOCX / XLSX / CSV / HTML` 后，安卓端自动写入手机 `文档 (Documents) / 沐源医话/` 目录，并可一键通过系统原生分享弹窗发送到微信、WPS 或文件管理器。
  5. **WebDAV / S3 云端加密同步**：点击顶部 **“云同步”**，可绑定坚果云、Alist、Nextcloud、NAS 或 MinIO / Cloudflare R2 / 阿里云 OSS，支持启动自动同步、保存自动同步与 **AES-256-GCM 端到端加密**，并自动维护本机恢复快照。
- **🔐 Android 固定正式签名配置（小白 5 步搞定！解决覆盖安装冲突、升级不丢数据）**：
  - **为什么会出现「应用未安装：软件包与现有软件包存在冲突 / 安装包的开发者签名有异常」？**
    因为旧版 GitHub Actions 每次打包都在全新虚拟机上执行 `assembleDebug`，会自动生成一个**随机临时的 `debug.keystore`**，导致新版和旧版签名不同，安卓系统会强制拒绝覆盖安装。
  - **第 1 步：确认电脑有 `keytool` 工具**
    打开终端（Windows 按 `Win` 键搜 **PowerShell**；Mac 按 `Cmd + 空格` 搜 **终端**），输入 `keytool` 回车。若提示找不到命令，请先安装 **JDK 21**（如 `Temurin JDK 21`，一路点下一步）并重开终端。
  - **第 2 步：生成固定签名文件 `release.jks`（只需做一次，务必离线备份，切勿上传到 GitHub 仓库）**
    ```bash
    keytool -genkeypair -v -keystore release.jks -keyalg RSA -keysize 2048 -validity 10000 -alias muyuan
    ```
    - 提示输入密钥库口令时，设置一个纯字母+数字且好记的密码（输入时屏幕不显示星号属正常现象），再输一遍确认。
    - 名字/组织/城市等可随便填或直接回车，最后输入 `y` 确认；询问 `<muyuan>` 的密钥口令时**直接按回车**（与签名库密码保持一致）。
    - 生成后立刻把 `release.jks` 备份到 U盘/网盘，并牢记密码！
  - **第 3 步：将 `release.jks` 转成单行 Base64 文本（直接复制进剪贴板）**
    - **Windows PowerShell**：
      ```powershell
      [Convert]::ToBase64String([IO.File]::ReadAllBytes("release.jks")) | Set-Clipboard
      ```
    - **macOS**：
      ```bash
      base64 -i release.jks | tr -d '\n' | pbcopy
      ```
    - **Linux**：
      ```bash
      base64 -w 0 release.jks
      ```
  - **第 4 步：在 GitHub 仓库填写 4 个 Secrets（Name 必须全大写且一字不差）**
    打开仓库 **Settings → Secrets and variables → Actions → New repository secret**，分 4 次添加：

    | Name（名称） | Secret（填写内容） |
    | :--- | :--- |
    | `ANDROID_KEYSTORE_BASE64` | 粘贴第 3 步得到的完整单行 Base64 文本（无多余换行/空格） |
    | `ANDROID_KEYSTORE_PASSWORD` | 第 2 步设置的密码 |
    | `ANDROID_KEY_ALIAS` | `muyuan` |
    | `ANDROID_KEY_PASSWORD` | 同上密码（第 2 步按了回车则填相同密码） |

  - **第 5 步：重新打包并完成「唯一一次」切换安装**
    1. 先在旧版手机 App 内点击「数据备份 / 多端备份」导出 **JSON 备份**；
    2. 在 GitHub 仓库 **Actions** 中手动点击 **Run workflow** 或推送一次代码，流水线检测到上述 4 个 Secrets 后会自动构建 **固定正式签名 Release APK**（构建结束自动销毁临时 `release.jks`；若未配置会发出黄色警告并暂时回退到临时 debug 签名）；
    3. 下载新版 `.apk` → 卸载旧的临时签名版 → 安装新版正式签名 APK → 导入刚才的 JSON 备份。**此后所有新版本均可直接覆盖安装，保留全部本地数据，不再出现签名冲突！**

### 4. 坚果云 (Jianguoyun) WebDAV 云端同步超详细配置步骤（小白2分钟搞定）
为了让医生在诊室电脑、随身出诊手机或平板之间无缝同步医案，推荐使用坚果云 WebDAV：
1. **获取坚果云应用密码**：
   - 电脑登录 [坚果云官网 (jianguoyun.com)](https://www.jianguoyun.com/)；
   - 点击右上角账户名 -> **账户信息** -> **安全选项**；
   - 页面向下拉找到 **第三方应用管理**，点击 **添加应用**；
   - 应用名称输入 `沐源医话`，点击 **生成密码**，并**立即复制**弹出的 16 位专属密码。
2. **在沐源医话中填写配置**：
   - 打开“沐源医话”，点击顶部右上角 **“云同步”** 图标；
   - 协议选择：`WebDAV`；
   - **服务器地址**：`https://dav.jianguoyun.com/dav/`
   - **登录账号**：填写坚果云注册邮箱（如 `doctor@163.com`）；
   - **应用密码**：粘贴刚才在后台生成的 16 位专属应用密码（**注意：切勿填写坚果云网站登录密码！**）；
   - **远端路径**：填写 `/沐源医话备份/` 或保留默认 `/muyuan-ehr`（安卓新版 APK 内置原生 OkHttp 通道可自动建目录；若在不支持 `MKCOL` 的旧版壳中运行，可先在坚果云新建同名文件夹或填 `/`）；
   - **端到端加密密码**：自行设定一个您专属的强密码（如 `MyTcmClinic2026!`）；
3. **开启加密与立即同步**：
   - 勾选 **“开启端到端加密 (AES-256-GCM)”**；
   - 点击 **“测试连接”** 或 **“立即双向同步”**，数据将在本机加密后上传，并在其他设备输入相同配置一键拉取合并。

### 5. 自建 Alist / Nextcloud / 局域网 NAS WebDAV 配置
- **Alist 挂载网盘**：服务器地址填 `http://192.168.1.100:5244/dav/`，填入 Alist 账号与密码，路径填挂载目录（如 `/网盘/沐源医话/`）。
- **群晖 / QNAP NAS**：开启 WebDAV Server 套件，地址填 `https://你的NAS域名:5006/` 或局域网地址。
- **防止幽灵复活与误删**：系统内置毫秒级 LWW 时间戳 + Tombstone 墓碑记录，并自动维护 15 份本机时光机快照，误删可一键回滚。

### 6. App / 网页更新后数据会丢失吗？
- **Web 网页版 / PWA 桌面应用**：只要在**同一个域名**下更新上线，浏览器 `IndexedDB` (`muyuan_ehr_db_v2`) 与 `localStorage` 全部原封不动保留；系统数据库升级采用增量建表（`onupgradeneeded`），**正常刷新更新不会丢数据**（仅“清除网站数据”或更换新域名会看不到旧库）。
- **Windows 电脑端**：用同一浏览器（或同一启动端口）打开新版文件，数据保留；若更换目录/端口或更换浏览器，升级前导出 JSON 备份再导入即可。
- **Android 安卓端**：只要新旧 APK 使用**同一套固定正式签名**（`release.jks`）直接**覆盖安装**，安卓私有沙盒内的患者、医案、图片与自拟方 **100% 保留不丢失**；若**卸载重装**或新旧安装包签名不一致，安卓系统会清空原 App 数据目录，因此升级前建议先导出 JSON 备份或完成一次云同步。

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
3. **自动打包 Windows x32/x64 原生安装包（Tauri NSIS `.exe` + `.msi`）与便携压缩包**：
   - **`build-windows-tauri-installers` 矩阵任务**：在 `windows-latest` 上并行编译 **`x86_64-pc-windows-msvc`（x64 64位）** 与 **`i686-pc-windows-msvc`（x32 32位）** 两套真实 Tauri 2 原生安装包，输出 `muyuan-yihua-v1.0.x-windows-x64-setup.exe`、`.msi`、`x32-setup.exe` 与 `x32.msi`（手动点击 Actions → Run workflow 时可选择 `tauri_frontend` 为 `react` 完整版或 `vue3` 工程）。
   - **`build-desktop-releases` 便携包任务**：同步生成带版本号与启动脚本的 `windows-x64-portable.zip` 与 `windows-x32-portable.zip` 作为免安装兜底。
4. **自动打包 Android APK 并生成升级日志直发 GitHub Releases**：
   - 自动拉取 Android SDK 并通过 `~/.gradle/init.d/maven-mirrors.gradle` 将 `repo.maven.apache.org` 原地改写为 **Google 官方 Maven Central GCS 镜像**（保留原仓库作为备用兜底，并带 `--max-workers=2` 与最多 3 次自动退避重试，彻底规避 GitHub 共享 IP 触发 HTTP 429 限流）。
   - 利用 Capacitor + Gradle 构建版本化的 Android 原生 APK（`muyuan-yihua-v1.0.x-android.apk`）：当仓库配置了 4 个固定签名 Secrets 时，自动使用 `release.jks` 签名打包 `assembleRelease`（确保后续版本可无损覆盖安装不丢数据），并在 `always()` 步骤中立即销毁临时密钥文件。
   - 打包完成后无需手动打 Tag，流水线会自动汇总两次发布间的提交记录生成中文**升级更新日志（Release Notes）**，自动创建版本 Tag 并将 **Windows x32/x64 原生安装包（`.exe`/`.msi`）、便携压缩包与 Android APK** 直接上传发布到仓库右侧的 **Releases** 栏目供用户直接下载！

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

### 教程 5-B：Linux 独立服务器全栈部署（Node.js `server.ts` + PM2 + AI 代理）
如果您希望在自己的云服务器上同时启用前端网页和服务端 AI 代理接口（`/api/ai/analyze-case` 与 `/api/ai/chat`）：
1. 在服务器上安装 Node.js 22/24 LTS 与 PM2（`npm install -g pm2`），上传项目代码后执行：
   ```bash
   npm install --legacy-peer-deps
   npm run build
   pm2 start "npm start" --name muyuan-yihua
   pm2 save
   ```
2. 默认监听 `3000` 端口（可通过环境变量 `PORT=3000` 自定义）。在 Nginx 中添加反向代理即可绑定域名和 HTTPS：
   ```nginx
   location / {
       proxy_pass http://127.0.0.1:3000;
       proxy_set_header Host $host;
       proxy_set_header X-Real-IP $remote_addr;
       proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
       proxy_set_header X-Forwarded-Proto $scheme;
   }
   ```
> 💡 若仅使用本地病历录入、经典方库、八大格式导出与 WebDAV/S3 云同步，无需运行 Node.js，直接按上面「教程 5」用 Nginx 托管 `dist/` 静态文件即可。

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
4. 编译完成后点击右下角 `locate` 找到 `app-debug.apk`（如需与 GitHub Actions 发布的 APK 相互覆盖安装且不丢失数据，请在 Android Studio **Build → Generate Signed Bundle / APK** 中选择同一个 `release.jks` 固定签名文件打包正式版），通过微信或数据线发送到手机上即可安装使用。

### 教程 8：Vue3 + Vite + Tauri 2 桌面端（Windows x32/x64 安装包）本地构建
1. 确保已安装 Node.js 22/24、[Rust (`rustup`)](https://rustup.rs/) 与 Visual Studio Build Tools（勾选“使用 C++ 的桌面开发”及对应 `x86/x64` 工具集）。
2. 如需单独运行 Vue 3 前端界面：
   ```bash
   cd frontend-vue3-tauri
   npm install
   npm run dev   # 打开 http://localhost:1420
   ```
3. 如需在本地打 Windows 安装包（x64 或 x32）：
   ```bash
   # 先添加所需 Rust 编译目标
   rustup target add x86_64-pc-windows-msvc i686-pc-windows-msvc

   # 构建 64 位 NSIS .exe + .msi 安装包
   npx @tauri-apps/cli build --target x86_64-pc-windows-msvc --bundles nsis,msi

   # 构建 32 位 NSIS .exe + .msi 安装包
   npx @tauri-apps/cli build --target i686-pc-windows-msvc --bundles nsis,msi
   ```
   > 提示：若希望 Tauri 壳内打包 `frontend-vue3-tauri/`，可在 `src-tauri/tauri.conf.json` 将 `frontendDist` 改为 `../frontend-vue3-tauri/dist`，或在 GitHub Actions 手动运行工作流时将 `tauri_frontend` 选为 `vue3`。

### 教程 9：微信小程序 & H5（`taro-vue3-miniapp` 一份代码双端输出）
1. 进入独立子工程目录安装依赖：
   ```bash
   cd taro-vue3-miniapp
   npm install
   ```
2. **输出微信小程序**：
   ```bash
   npm run dev:weapp    # 开发实时监听（输出至 dist/）
   npm run build:weapp  # 生产打包（输出至 dist/）
   ```
   打开 **微信开发者工具** → 导入项目 → 目录选择 `taro-vue3-miniapp/`（将 `project.config.json` 中的 `touristappid` 换成自己的正式 AppID），即可真机预览与上传审核。
3. **输出移动端 H5**：
   ```bash
   npm run dev:h5       # 开发预览
   npm run build:h5     # 生产打包（输出至 dist-h5/，已配 publicPath: './' 与 hash 路由）
   ```
   直接将 `dist-h5/` 上传到 GitHub Pages、Cloudflare Pages、Vercel、Netlify、Nginx 或宝塔虚拟主机即可运行！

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

### 坑 16：手机批量上传多张高清舌苔/化验单照片撑爆浏览器 `localStorage`
- **现象**：现代手机相机拍摄一张照片往往在 5MB–12MB 之间，转为 Base64 后接近 15MB；若在一个医案中连续批量导入 3 张原图，会瞬间突破浏览器 `localStorage` 的 5MB–10MB 配额限制导致 `QuotaExceededError` 保存失败。
- **避坑解法**：在 `src/components/ConsultationForm.tsx` 中为每个板块的“导入多张图片”和“拍照上传（支持 `multiple` 连选）”接入 `compressImageFile` 前端 Canvas 等比压缩管线（最长边限制 1400px，JPEG 0.82 清晰度），既保证舌苔脉络与化验单数字清晰可辨，又将单张体积压至 ~120KB–250KB，轻松支持单次看诊多图批量存储与全格式导出。

### 坑 17：Android APK 与 Web 子路径部署时图标丢失或显示默认机器人图标
- **现象**：Capacitor 初次执行 `npx cap add android` 生成的是安卓默认蓝色机器人图标，且若 `manifest.webmanifest` 或 `index.html` 中使用 `/favicon.ico` 绝对路径，在 GitHub Pages 子目录部署下会图标加载 404。
- **避坑解法**：`index.html` 与 `public/manifest.webmanifest` 统一使用 `./` 相对路径引用多尺寸 Favicon 与 PWA 图标；同时在 `.github/workflows/deploy.yml` 的 `build-android-apk` 流程中，于 `npx cap sync android` 之后自动将 `assets/android/mipmap-*` 覆盖写入安卓工程 `res/` 目录并同步背景色 `#065F46`，确保三端均稳定呈现品牌专属视觉图标。

### 坑 18：Android APK 内 `<a download href="blob:...">` 点击无效导致所有文档无法导出
- **现象**：Web 浏览器能正常下载的 `JSON / TXT / MD / DOC / XLSX / CSV / HTML` 文件，打包成 Android Capacitor APK 后，点击下载按钮毫无反应，也不会触发系统文件管理器。
- **原因**：Android 原生 `WebView` 默认不拦截 `blob:` 协议的 `<a download>` 触发，且浏览器 `navigator.share({ files })` 在部分安卓 WebView 中被禁用。
- **避坑解法**：引入 `@capacitor/filesystem` 与 `@capacitor/share`：在 `src/utils/exportImport.ts` 中判断 `Capacitor.isNativePlatform()` 后，将任意导出 `Blob` 转为 Base64 并直接写入原生 `Directory.Documents/沐源医话/` 与 `Directory.Cache/exports/`，同时通过 `@capacitor/share` 调起安卓系统原生 `FileProvider` 分享与存盘界面，实现 8 种文档在手机 APK 中 100% 稳定落地保存。

### 坑 19：纯网页端访问坚果云 WebDAV 或自建 MinIO 触发 CORS 跨域拦截，及多设备同步删除数据被“复活”
- **现象**：1) 浏览器端直接连接 `dav.jianguoyun.com` 会被浏览器同源策略 (CORS) 拦截；2) 在手机删除某患者后与电脑同步，若仅合并现存列表，已删除的患者会重新从电脑拉回手机（幽灵复活）。
- **避坑解法**：
  1. 在 `src/utils/cloudSync.ts` 中区分运行环境：Android APK 内自动调用原生 `CapacitorHttp.request(...)` 完全绕过 WebView CORS 限制直连各类 WebDAV/S3；纯 Web 端提供可选 CORS 代理地址栏位；
  2. 参考 Moodiary 同步核心设计了 `TombstoneRecord`（删除墓碑）+ `updatedAt`（毫秒级时间戳）LWW 合并算法，同时每次同步覆盖前在 IndexedDB 自动保存本机时光机快照，彻底避免数据误删或幽灵复活。

### 坑 20：WebDAV 云同步 401 鉴权失败（坚果云网页密码与独立应用密码混淆）
- **现象**：在云同步配置填写坚果云账号与密码后，点击同步始终提示 `401 Unauthorized` 授权失败。
- **原因**：坚果云出于安全保护，禁止直接使用网站主登录密码进行 WebDAV 访问，必须为每个客户端生成专门的第三方应用专属密码。
- **避坑解法**：登录坚果云网页版 -> 账户信息 -> 安全选项 -> 第三方应用管理 -> 添加“沐源医话”生成专用的 16 位密码，将该专属密码填入软件即可秒级连通。

### 坑 21：移动端底部中心浮动按钮遮挡与文字截断
- **现象**：在部分窄屏安卓手机或 iOS 全面屏上，底部中心“开方看诊”上浮按钮过大导致遮挡上方文字，或下方文字与其它 4 项不能水平对齐。
- **避坑解法**：在 `MobileBottomNav.tsx` 中采用 `relative` + `absolute -top-7` 独立图层定位浮动圆钮，并在文字上方保留 `w-5 h-5` 的不可见占位块，使文字基线与其他四个常规导航按钮 100% 绝对水平对齐，视觉清爽自然。

### 坑 22：多份《伤寒论》《金匮要略》资料药味括号分割与括号内剂量正则失效
- **现象**：合并 8 份经典方剂数据时，直接按逗号分割会把 `杏仁十个（去皮尖，炒）` 拆成 `杏仁十个（去皮尖` 和 `炒）` 两条错药味；同时排除汉字数字字符类会导致 `升麻二两`、`五味子半升`、`百合七枚` 等药名含数字/单位字样的药物无法拆出剂量。
- **避坑解法**：在 `scripts/merge_all_formulas.py` 中编写括号感知分割函数 `split_outside_parens()`（仅在括号深度为 0 时切分分隔符），并改用末尾锚定的非贪婪正则精确匹配剂量与单位，再配合繁简/异体别名表与误录剔除规则，最终干净合并出 257 首纯正经方。

### 坑 23：移动端弹窗顶栏多按钮挤压截断及图片无预览、误删无提示
- **现象**：手机端打开患者历史医案顶栏横排 3 个按钮时最右侧按钮显示不全；点击上传的舌苔照片无法放大看清细节；使用 `window.confirm` 删除确认在 iFrame 预览与安卓 WebView 中会被拦截失效。
- **避坑解法**：优化 `PatientHistoryModal.tsx` 顶栏按钮为 `flex-wrap` 与紧凑留白适配窄屏；在看诊页和历史医案中均接入全屏黑底灯箱（Lightbox）支持点击图片放大细看；全项目统一封装 `ConfirmModal.tsx` React 确认弹窗，实现所有删除操作安全提示。

### 坑 24：安卓 APK 更新覆盖安装报「软件包与现有软件包存在冲突 / 开发者签名有异常」
- **现象**：新版本 APK 无法直接覆盖旧版本安装，必须卸载旧版才能装上新版，导致本地患者与医案数据丢失。
- **原因**：GitHub Actions 每次都在全新虚拟机上执行 `./gradlew assembleDebug`，每次都会生成随机临时 `debug.keystore`，前后两个 APK 签名不同。
- **避坑解法**：在 `.github/workflows/deploy.yml` 中引入 4 个 GitHub Secrets（`ANDROID_KEYSTORE_BASE64`、`ANDROID_KEYSTORE_PASSWORD`、`ANDROID_KEY_ALIAS`、`ANDROID_KEY_PASSWORD`），固定使用同一份 `release.jks` 打包 `assembleRelease`（开启 `v1SigningEnabled` 与 `v2SigningEnabled`），并在构建结束时通过 `if: always()` 删除临时密钥文件。

### 坑 25：CI 脚本自动修改 `android/app/build.gradle` 时签名误插入 `signingConfigs.release`
- **现象**：如果在 `buildTypes { release { ... } }` 之前先插入了 `signingConfigs { release { ... } }`，直接使用全局正则 `/release\s*\{/` 会误匹配到第一个 `release {`（即 `signingConfigs` 内部），导致 Gradle 编译报错。
- **避坑解法**：先通过 `gradle.indexOf("buildTypes")` 将脚本拆分为前后两段，**只在 `buildTypes` 之后的文本中**替换插入 `signingConfig signingConfigs.release`，彻底杜绝误匹配。

### 坑 26：导出的 TXT 文件重新导入失败，全部数据被塞进同一条备注里
- **现象**：导出的 `.md` / `.json` 能正常结构化还原，但 `.txt` 导入时所有患者和原始 JSON 文本都挤成了一条患者记录。
- **原因**：`exportToTxt` 写入了 `<!--MUYUAN_JSON_START-->` 与 `<!--MUYUAN_JSON_END-->`（多了 `-->` 和 `<!--`），而导入正则匹配的是 `<!--MUYUAN_JSON_START\s*([\s\S]*?)\s*MUYUAN_JSON_END-->`，导致 `JSON.parse` 每次都抛异常并回退为普通文本。
- **避坑解法**：统一 `exportToTxt` 标记格式与 `exportToMd` 一致，同时把导入正则升级为兼容旧版/新版的 `<!--MUYUAN_JSON_START(?:-->)?\s*([\s\S]*?)\s*(?:<!--)?MUYUAN_JSON_END-->`；并额外编写纯文本结构化解析兜底器，即使手动删去了内嵌 JSON 块，依然能按 `[患者档案]` / `[就诊记录]` / `[诊疗记录]` / `[处方用药与医嘱]` / `[患者备注]` / `[EXAM_IMAGE]` / `[RX_IMAGE]` 完整还原。

### 坑 27：CSV 导入导出四大隐坑（漏掉无就诊患者、备注丢失、空行幽灵患者、中文乱码）
- **现象**：1) 只有档案没有看诊记录的患者在 CSV 导出后消失；2) `患者备注` 被拼进 `处方用药与医嘱` 里，导回后备注栏为空；3) CSV 末尾换行符会生成 `CSV患者_N` 空白幽灵患者；4) Windows Excel/记事本另存的 GBK CSV 导入后中文变 `` 乱码。
- **避坑解法**：
  1. `exportToCsv` 增加 `拼音` 与 `患者备注` 独立列，并补充导出 0 就诊患者的建档行；
  2. 导入解析时跳过全空行，对无就诊数据行只建患者不建空医案，并对不含 `患者备注` 列的旧版 CSV 自动从处方末尾拆分还原 `患者备注：`；
  3. `BackupRestoreModal.tsx` 改用 `file.arrayBuffer()` + `TextDecoder('utf-8', { fatal: true })`，失败时自动降级为 `TextDecoder('gb18030')`，兼容 Windows GBK 中文编码。

### 坑 28：手机端导入含大图 TXT/CSV 卡死或文件管理器选不到文件
- **现象**：将含多张高清 Base64 图片的 `.txt` / `.csv`（几 MB 以上）读取后直接塞进 `<textarea>`，在手机浏览器/安卓 WebView 中极易卡顿甚至崩溃；部分安卓文件管理器还会把 `.csv` / `.txt` 灰掉不让选。
- **避坑解法**：上传文本文件后直接预解析并存入 `pendingBinaryResult`，文本框内仅显示简洁统计摘要（格式、患者数、医案数、图片数）；同时将 `<input type="file" accept>` 扩展为 `.json,.txt,.md,.doc,.docx,.xlsx,.xls,.csv,.html,.htm,text/plain,text/csv,application/json`，并每次选完重置 `e.target.value = ''` 支持重复选同一文件。

### 坑 29：更新示例数据 `mockData.ts` 后浏览器仍显示旧记录，以及医案编号格式不一
- **现象**：源码里更新了初始示例患者或顺排了 `v-1`/`v-2`，但旧浏览器刷新后还是旧数据；且手工新建医案（`v-1766...`）、导入医案（`v-csv-...`）与初始示例（`v-1`）混排在同一时间轴里长短不一、排版凌乱。
- **避坑解法**：
  1. 应用采用本地优先存储（IndexedDB 优先保留用户已保存记录，绝不会在升级代码时擅自覆盖老数据），如需看到最新初始示例，清除站点缓存数据即可；
  2. 在 `PatientHistoryModal.tsx` 中保留原始 `visit.id`（用于编辑/删除/云同步匹配，悬停编号可查看），界面统一按就诊时间顺排格式化为 `V001`、`V002`、`V003`…，并将医案卡片顶部按钮样式与上方患者档案卡片完全统一。

### 坑 30：客户端直调大模型崩溃、`PORT` 类型报错及免费层 403 限流
- **现象**：浏览器端直接 `new GoogleGenAI()` 缺乏密钥会导致运行时报错；服务端 `const PORT = process.env.PORT || 3000` 传入 `app.listen()` 在 TypeScript 严格检查下报错；部分区域调用免费 Gemini 接口返回 403。
- **避坑解法**：在 `server.ts` 中使用 `Number(process.env.PORT || 3000)`，将看诊辨证与对话请求统一迁移至后端代理 `/api/ai/analyze-case` 与 `/api/ai/chat`，并在前端内置多模型 API 本地配置中心（支持切换 DeepSeek、硅基流动、通义千问及任意 OpenAI 兼容网关，秘钥仅保存在本地 `localStorage`）。

### 坑 31：IndexedDB 新增方剂表升级版本时不能覆盖清空老数据
- **现象**：为了单独持久化自拟/导入方剂而提升 `DB_VERSION`（`1` → `2`）时，若在 `onupgradeneeded` 里重建或删除原有对象仓库，会导致老用户本机患者和医案全部丢失。
- **避坑解法**：在 `src/utils/storageEngine.ts` 的 `onupgradeneeded` 中仅使用 `if (!db.objectStoreNames.contains(STORE_CUSTOM_FORMULAS))` 安全增量建表，完整保留既有 `patients`、`visits`、`tombstones`、`snapshots` 数据与旧版 `localStorage` 无损迁移。

### 坑 32：导入“纯方剂 JSON”时若用户选了“覆盖替换”可能误清全部病历
- **现象**：用户只导了一份单独保存的自拟方 JSON 文件，如果恢复弹窗在「覆盖替换」模式下把文件里的空数组 `patients: []`、`visits: []` 当成全量备份执行，就会清空软件里原有的全部患者和医案。
- **避坑解法**：`parseTextImport` 对仅含方剂的 JSON 自动标记 `sourceFormat: 'JSON方剂'`，`BackupRestoreModal.tsx` 检测到 `isFormulaOnlyFile` 时强制保护现有患者与医案记录，仅合并导入新增方剂。

### 坑 33：CSV 与 XLSX 混存医案与自拟方剂导致的列错位、ID 冲突与图片截断
- **现象**：把方剂强行塞进 CSV 医案表头会导致列对齐崩溃；把方剂图片塞进 XLSX `诊疗图片数据` 表容易与医案 `visitId` 冲突且受限于 Excel 单格 32,767 字符上限。
- **避坑解法**：CSV 在末尾使用专属分隔标记 `###MUYUAN_CUSTOM_FORMULAS###` 另起独立方剂表头与数据区；XLSX 新增第 4、5 工作表 `自拟与导入方剂` 和 `方剂图片数据`（以 `方剂ID` 为键按 30,000 字符分片），导入时自动无损拼接还原。

### 坑 34：DOCX 导出的未索引文件与云端多设备删除自拟方“幽灵复活”
- **现象**：往 `.docx` ZIP 包里塞入未在 `[Content_Types].xml` 注册的自定义 JSON 文件会导致部分版本的 Word/WPS 提示文件损坏；删除自拟方后与其他设备云同步若无墓碑标记，老设备会把它重新拉回。
- **避坑解法**：DOCX 严格写入标准 OOXML 标题、段落（`[自拟方剂] 方名：...｜分类：...｜来源：...｜方剂ID：...`）与 `ImageRun` 图片，导入时从段落关系中直接还原方剂图文；云同步与本地存储为被删方剂写入 `entityType: 'formula'`、`id: 'formula:<id>'` 删除墓碑，并通过 `updatedAt` 毫秒级时间戳 LWW 增量合并彻底杜绝幽灵复活。

### 坑 35：`.github/workflows/deploy.yml` 第 221 行报 `You have an error in your yaml syntax`
- **现象**：在 `run: |` 多行脚本里嵌入了未按 YAML 块级缩进对齐的多行 JS 模板字符串（`signingBlock`），导致 YAML 解析器在遇到 `release {` 时误以为代码块已结束并直接报错失败。
- **避坑解法**：将多行模板字符串改为严格缩进在 `run: |` 代码块内部的数组拼接写法（`[...].join("\n")`），确保每一行非空内容的缩进都严格大于 `run:` 的缩进层级。

### 坑 36：GitHub Actions 构建安卓 APK 报 `429 Too Many Requests`（Maven Central 限流）
- **现象**：已成功识别固定签名 Secrets，但 Gradle 在解析 `kotlin-stdlib`、`guava`、`asm` 等依赖时从 `https://repo.maven.apache.org/maven2/...` 批量收到 HTTP `429 Too Many Requests`，构建 12 秒即退出。
- **避坑解法**：在 `.github/workflows/deploy.yml` 中新增 `Configure Gradle Maven Central Mirrors (Avoid HTTP 429)` 步骤，生成 `~/.gradle/init.d/maven-mirrors.gradle` 初始化脚本，在 `settingsEvaluated` 与 `gradle.allprojects` 中使用全限定类 `org.gradle.api.artifacts.repositories.MavenArtifactRepository` 将 `repo.maven.apache.org` 原地改写为 **Google 官方 Maven Central GCS 镜像**（`https://maven-central.storage-download.googleapis.com/maven2/`），保留 `MavenCentralFallback` 备用兜底，并为 `./gradlew` 增加 `--max-workers=2`、60s 超时与最多 3 次自动退避重试（15s / 30s）。

### 坑 37：自拟方 TXT 混合分隔符、空格分隔药味拆解及 XLSX `患者备注` 列遗漏
- **现象**：1) 多方 TXT 同时混用 `[自拟方剂]` 与 `---` 分隔线时两首方剂会被误合为一方；2) 输入 `甘草 12g 黄芩 9g` 等空格分隔处方时被当成一味药；3) 导出 Excel (`.xlsx`) 的 `医案明细` 工作表缺少独立的 `患者备注` 列，往返导入后备注变空。
- **避坑解法**：在 `src/utils/formulaImport.ts` 中对按 `[自拟方剂]`/`【方名】` 切分后的区块再次按 `---`/`===` 二次切分，并增强 `parseHerbComposition` 支持拆解多组空格分隔的“药名+剂量”；同时在 `src/utils/exportImport.ts` 中为 XLSX `医案明细` 补全 `患者备注` 列并在导入时优先读取 `患者备注`。

### 坑 38：开发预览环境控制台出现 `createWebSocketModuleRunnerTransport@.../@vite/client` 报错
- **现象**：预览页面控制台偶发 Vite dev client 的 WebSocket 连接失败堆栈。
- **原因**：云端开发预览环境按设计禁用了 HMR 热更新 WebSocket（`DISABLE_HMR=true`），并非业务代码错误，也不会影响打包或正式部署运行。
- **避坑解法**：无需修改 `vite.config.ts`，确认构建与 `tsc --noEmit` 通过后直接忽略该提示即可。

### 坑 39：CSV 各类现实表格变体解析失败与 XLSX 导出重复拼接 `患者备注`
- **现象**：1) 部分地区 Excel/WPS 另存的 CSV 使用 `;` 分号或 `\t` 制表符（TSV）分隔、或表头前带标题行/空行时无法识别，直接把整段表格塞进单个患者备注；2) 纯方剂 CSV 无患者列时被跳过；3) 第三方表头列名不统一（如 `病人姓名`/`手机`/`病情`/`备注`）导致导入为空；4) 部分安卓文件管理器选不到 `.csv` 文件；5) 导出 `.xlsx` 时 `处方用药与医嘱` 默认 `includeAdvice = true`，导致 `患者备注` 同时出现在处方栏和备注栏（重复 44 字）。
- **避坑解法**：
  1. 在 `src/utils/exportImport.ts` 中新增 `detectCsvDelimiter()`（自动识别 `,` / `;` / `\t` 并跳过单格标题行）、`findHeaderIdx()`（扫描前 5 行定位真实表头）、`extractCsvImages()`（容忍换行 Base64）、常用中英文列名别名匹配与纯方剂 `CSV方剂` 安全返回（覆盖恢复模式下不误删现有病历）；
  2. 在 `src/components/BackupRestoreModal.tsx` 中补全 `.tsv`、`text/comma-separated-values`、`application/vnd.ms-excel` 文件选择类型，并在手动编辑文本框时清空旧 `selectedFileName`；
  3. 修复 `exportToXlsx` 调用 `getVisitPrescriptionSummaryText(v, false)` 并在 XLSX 导入时走 `splitPrescriptionAndAdvice`，使 CSV 与 JSON、XLSX、MD、TXT 的解析还原结果完全一致。（提示：若需在 Excel 中手动编辑含大图的备份，建议优先使用 **XLSX** 格式，避免 Excel 直接另存 CSV 时截断超过 32,767 字符的 Base64 图片单元格。）

### 坑 40：安卓 APK 坚果云 WebDAV 云同步报 `Expected one of [OPTIONS, GET, HEAD, POST, PUT, DELETE, TRACE, PATCH] but was PROPFIND / MKCOL`
- **现象**：在 Android APK 内使用坚果云 WebDAV 时，点击 **「测试连接」** 报错 `Expected one of [...] but was PROPFIND`；点击 **「仅上传覆盖云端」** 或 **「立即双向同步」** 报错 `Expected one of [...] but was MKCOL`。
- **原因**：Capacitor 内置的 `CapacitorHttp` 在 Android 端底层直接调用 Java 原生 `HttpURLConnection.setRequestMethod(method)`。Android JDK 的 `HttpURLConnection` 白名单硬编码仅允许常规 HTTP 动词（`OPTIONS/GET/HEAD/POST/PUT/DELETE/TRACE/PATCH`），遇到 WebDAV 扩展动词 `PROPFIND` 和 `MKCOL` 时会直接在本地抛出 `ProtocolException`，请求根本发不出去；同时部分中文远端路径未进行分段 URI 编码也会引起部分服务端异常。
- **避坑解法**（借鉴 Moodiary 原生网络栈设计并实现双保险）：
  1. **CI 注入原生 OkHttp WebDAV 插件（彻底原生支持）**：在 `.github/workflows/deploy.yml` 构建 Android APK 时自动注入 `WebDavHttpPlugin.java`（依赖 `com.squareup.okhttp3:okhttp:4.12.0`）并在 `MainActivity.java` 的 `super.onCreate` 之前注册 `registerPlugin(WebDavHttpPlugin.class)`。OkHttp 不受 `HttpURLConnection` 动词白名单限制，完整支持 `PROPFIND`、`MKCOL`、`PUT`、`GET`、`OPTIONS` 等全部 WebDAV 方法；
  2. **JS 层智能降级与中文路径归一化**：在 `src/utils/cloudSync.ts` 中优先调用 `NativeWebDavHttp`（若为未注入原生插件的本地打包环境且抛出 `Expected one of` 错误，则自动降级用标准 `GET` 完成服务器/鉴权探测与已存在目录确认，并给出明确的手动建目录或 `/` 根目录提示）；同步自动补全 `dav.jianguoyun.com` 的 `/dav` 前缀并对中文路径逐段执行 `encodeURIComponent`；
  3. **移动端同步界面适配**：在 `src/components/CloudSyncModal.tsx` 中将窄屏协议切换条改为自动换行的响应式网格，防止手机窄屏下选项被横向裁切，并在 WebDAV 表单底部新增坚果云 16 位应用专用密码填写提醒。

### 坑 41：覆盖恢复、云端拉取或纯方剂导入时，需要按需隔离或同步「自拟/导入方剂及图片」
- **现象**：1) 医生有时只想迁移或覆盖**患者医案**，不希望导入的旧备份把本机新积累的自拟方/拍照存方清掉或弄乱；2) 相反，在多格式导出（`JSON/TXT/MD/DOC/DOCX/XLSX/CSV/HTML`）、云端备份与本机快照时，又需要确保来自「导入方剂/自拟方」与「图片存方」的 TXT/JSON 和高清方剂图片能被明确选择一起带走。
- **避坑解法**：
  1. 在 `BackupRestoreModal.tsx`、`PatientHistoryModal.tsx`（单患者 8 格式导出菜单）、`CloudSyncModal.tsx`（Tab 1 云同步 & Tab 2 本地快照备份/回滚）全部接入独立的 **导出/备份复选框** 与 **导入/同步复选框**；
  2. 在 `App.tsx` 的 `handleRestoreData` 与 `handleApplySyncedDataset` 中采用“仅当传入 `Array.isArray(...)` 时才更新 `customFormulas`”策略——当用户取消勾选“方剂一起导入”时，传入 `undefined` 即可无损导入患者与医案且 **100% 原封不动保留本机已保存的方剂与图片**；
  3. 在 `cloudSync.ts` 中分别判定 `syncExportCustomFormulas` 与 `syncImportCustomFormulas`（并过滤对应的 `formula` 删除墓碑），避免在仅同步病历时误上传空方剂覆盖云端，或误清空本机方剂。

### 坑 42：CSV 含换行多图、`[自拟方剂]` 正文、Excel 二次保存、`0` 岁儿童及 DOCX 备注拆分与其它格式不一致
- **现象**：1) 导出的 CSV 中若某单元格内用换行分隔多张图片 Base64，仅第 1 张能还原，第 2 张起丢失 `data:image/` 前缀；2) CSV 诊疗记录里恰好出现 `[自拟方剂]` 或 `[患者档案]` 字样时，整份 CSV 会被提前拦截进纯文本 TXT 解析分支导致数据丢失；3) Excel 另存 CSV 时会把方剂分隔行改成带引号与尾逗号的 `"###MUYUAN_CUSTOM_FORMULAS###",,,,`，导致方剂区无法切分；4) 首行标题带分号 `;` 会干扰分隔符嗅探、列名模糊匹配会把 `建档日期` 当成 `日期`（给 0 就诊患者凭空捏造空医案）、`p.age || 40` 会把 `0` 岁婴幼儿悄悄改成 `40` 岁、`tags.join` 遇到缺省空标签字段可能报错；5) `DOCX` 导入未把处方段中的 `患者备注：` 拆分至独立 `advice` 字段，且旧版/GB18030 CSV 开头带 UTF-8 BOM `\uFEFF` 未清零。
- **避坑解法**：
  1. 在 `src/utils/exportImport.ts` 中修复 `extractCsvImages` 的换行切片正则为 `/\|\|\||(?:\r?\n)+(?=\s*data:image\/)/`（零宽前瞻保留后续每张图片的 `data:image/` 前缀）；
  2. 统一在 `parseTextImport`、`decodeTextBuffer` 及表头规范化中剥离 UTF-8 BOM `\uFEFF`，并把 `tryParseCsvImport` 优先级提前至 `[患者档案]`/`[自拟方剂]` TXT 兜底分支之前（同时禁止 `.csv/.tsv` 落入 TXT 兜底）；
  3. 改进 `detectCsvDelimiter`（引号外多行扫描）、`findHeaderIdx`（精确+部分匹配综合打分）、`colIdxAny`（排除 `*建档*/首诊*` 与 `*数量/*图片*` 误匹配）以及正则 `/^"?###MUYUAN_CUSTOM_FORMULAS###"?(?:[,;\t]*)(?:\r?\n|$)/m`（兼容 Excel 二次保存）；
  4. 为全格式（CSV / XLSX / DOCX / TXT）导出导入统一改用 `age ?? 40` 与严格数值校验（完整保留 `0` 岁患儿），修复 `DOCX` 导入走 `splitPrescriptionAndAdvice` 拆分 `患者备注：`，使 **CSV、JSON、XLSX、MD、DOC、DOCX、TXT、HTML 八大格式导入解析效果 100% 完全一致**。

### 坑 43：导入大体积带图备份或批量方剂时界面“静默无反馈”，用户误以为卡死并重复点击
- **现象**：导入几十 MB 的 DOCX / XLSX / CSV 含图备份、云端拉取合并或批量方剂图片压缩时，若只在最后显示成功提示，过程中浏览器/手机端无百分比与阶段指示，用户容易重复点击触发多次解析或误关弹窗。
- **避坑解法**：
  1. 新增统一进度组件 `src/components/ImportProgressBanner.tsx`，在 `BackupRestoreModal.tsx`、`FormulaImportModal.tsx` 及 `CloudSyncModal.tsx`（含本地快照回滚）全面展示 **「开始导入 → 读取解析 → 正在导入 → 导入成功 / 导入失败」** 实时进度条、百分比数字与细粒度计数/失败原因说明；
  2. 在 `src/utils/cloudSync.ts` 的 `executeCloudSync` 中增加 `onProgress` 阶段回调，并在本地文本/二进制解析与存储写入节点间加入轻量级微渲染让渡，确保页面在开始导入、解析中、写入中、成功或失败各阶段都能实时刷新进度且在导入期间禁用重复触发。

### 坑 44：Linux/容器环境运行 `generate_pdf.cjs` 因缺少特定字体路径报错 `ENOENT`
- **现象**：直接写死 `/usr/share/fonts/truetype/arphic-gbsn00lp/gbsn00lp.ttf` 时，在仅预装 `unifont.otf` 或 `NotoSansCJK` 的 Linux 容器中执行 `node scripts/generate_pdf.cjs` 会因找不到字体文件直接崩溃。
- **避坑解法**：在 `scripts/generate_pdf.cjs` 中配置 `FONT_CANDIDATES` 字体候选列表，依次探测 `arphic`、`NotoSansCJK`、`wqy-zenhei` 以及广泛存在的 `/usr/share/fonts/opentype/unifont/unifont.otf`，并自动将生成的 PDF 同步复制至 `public/`，确保任意环境都能稳定产出不乱码的中文 PDF 操作手册。

### 坑 45：浏览器 IndexedDB 存大量 Base64 大图卡顿、COOP/COEP 限制、微信 WebView OPFS 失效与无损升级迁移
- **现象**：1) 把大量高清舌苔/检查单 Base64 字符串直接写入 IndexedDB 或数据库行内，查询整张列表时内存暴涨且同一张图片被反复存储；2) GitHub Pages 与通用静态托管默认无法配置 `COOP/COEP` 响应头，直接调用依赖 `SharedArrayBuffer` 的 OPFS VFS 会报 `SharedArrayBuffer is not defined`；3) 微信内置浏览器（`MicroMessenger`）对 OPFS 的 `createWritable()` 支持不完整导致写库报错；4) 升级迁移存储引擎时若自动删掉旧 IndexedDB，万一用户设备中途断电或页面刷新容易丢数据。
- **避坑解法**（统一 `storageApi` + Tauri 原生 Command / Web `sqlite-wasm + OPFS` + 媒体与数据库彻底分离）：
  1. **封装统一 `storageApi` 接口与多端路由**：由 `src/utils/storageApi.ts` + `src/utils/storageAdapter.ts` 自动按平台选择：
     - **PC 桌面端（Tauri Desktop）**：通过 Tauri `#[tauri::command]` 直接调用 Rust 原生 `rusqlite`（`app.db`）与本地文件夹 `assets/`，图片/视频均按 `SHA-256` 命名去重；并提供 `export_save_to_user_dir` 命令将导出文件直存 `下载/沐源医话/` 或 `文档/沐源医话/`；
     - **Web（浏览器 / H5）**：`@sqlite.org/sqlite-wasm`（独立 Web Worker）+ OPFS，且在 `opfsUtil.ts` 识别微信 `MicroMessenger` UA 时自动平滑降级 `IndexedDB`；
     - **Android（Tauri Mobile / Capacitor）**：将 `app.db` 与 `assets/` 直接写入安卓 App 私有沙盒目录（`$APPDATA/muyuan_ehr/` / `Directory.Data`），免外置存储权限且卸载外不泄漏；
     - **微信小程序（WeChat MiniProgram）**：`src/utils/adapter-wx-miniprogram.ts`（`wx-miniprogram`）通过 `wx.env.USER_DATA_PATH/assets` + `FileSystemManager` 落盘媒体，结合 `wx.getStorageSync/setStorageSync` 维护结构化索引。
  2. **零 COOP/COEP 依赖与 SQLite v2 自动无损迁移**：Web 端 `sqliteWorker.ts` 优先启用 `installOpfsSAHPoolVfs()`，并在 `sqliteWorker.ts` 与 `src-tauri/src/lib.rs` 同步升级至 `SCHEMA_VERSION = 2`（新增 `assets` 索引表以及 `visit_images`/`formula_images` 的 `thumb_hash`、`file_size`、`remote_url` 字段），通过 `PRAGMA user_version` + `PRAGMA table_info` 自动执行幂等平滑迁移。
  3. **统一媒体处理管线与魔数 MIME 探测**：`src/utils/mediaProcessor.ts` 统一将上传图片等比压缩至 `≤1920px` WebP/JPEG（q=0.85）并生成 `≤320px` 缩略图（q=0.72），对压缩后二进制计算 `SHA-256` 提前去重落盘 `assets/<sha256>.<ext>`；所有端统一通过 `sniffMimeFromBytes` 按文件头魔数校验真实 MIME 类型，SQLite 行内**绝不存储 Base64 字符串**。
  4. **非破坏性迁移、加密 `.enc.zip` 校验包与哈希优先云同步**：首次切换至 SQLite 时绝不自动删旧 IndexedDB；支持打包导出 **`app.db + assets/* + manifest.json`** 的 `.zip` 恢复包（可选 **AES-256-GCM 加密 `.enc.zip`**，PBKDF2 100k），导入时支持 **`合并更新 / 保留本机跳过重复 / 覆盖恢复`** 三种冲突策略、自动执行 v2 表结构迁移与缺失媒体审计（`missingAssetCount`）；云同步（`cloudSync.ts`）优先比对去时间戳的内容哈希指纹，并增量去重上传 `assets/<hash>.<ext>` 与 `muyuan-assets-manifest.json`（保留内联 JSON 包作降级兜底）。

### 坑 46：GitHub Actions 构建 Windows x32 / x64 Tauri 安装包（`.exe` / `.msi`）交叉编译与版本同步
- **现象**：1) 只打包便携 `.zip` 时缺少真正的桌面安装器、开始菜单快捷方式与离线 WebView2 桌面壳；2) 32 位目标 `i686-pc-windows-msvc` 与 64 位目标 `x86_64-pc-windows-msvc` 在 `windows-latest` 上并行编译若未设置 `fail-fast: false`，单架构波动会拖垮整条发布流水线；3) `tauri.conf.json` 版本号若写死 `1.0.0`，生成出的安装包文件名和“控制面板 → 卸载程序”里不会跟着递增。
- **避坑解法**：
  1. 在 `.github/workflows/deploy.yml` 新增 `build-windows-tauri-installers` 矩阵任务，分别编译 `x86_64-pc-windows-msvc`（x64）与 `i686-pc-windows-msvc`（x32）的 `--bundles nsis,msi`，并配置 `fail-fast: false` + `swatinem/rust-cache@v2` 缓存加速；
  2. 编译前通过 Node 脚本动态将自动递增后的 `VERSION_NUM` 写入 `src-tauri/tauri.conf.json`，并将产出的安装包统一重命名为 `muyuan-yihua-vX.Y.Z-windows-{x64|x32}-setup.exe` 与 `.msi` 上传至 GitHub Releases；
  3. 下载产物时对双架构分别加 `continue-on-error: true`，确保便携 `.zip` 与 Android `.apk` 始终稳定发布。

### 坑 47：Vue3 + Tauri 双前端共存导致根目录 `tsc` 报错，以及 Taro Vue3 小程序/H5 输出目录与路由冲突
- **现象**：1) 在同一仓库同时维护 React 主预览端、`frontend-vue3-tauri/` 与 `taro-vue3-miniapp/` 时，根目录执行 `tsc --noEmit` 会误扫描 `.vue` 文件与 Taro 依赖而报错；2) Taro 默认同时编译小程序与 H5 时若共用同一个 `dist/` 输出目录，后打包的一端会覆盖另一端；3) H5 默认 `browser` 路由部署在 GitHub Pages 二级子目录刷新即 404。
- **避坑解法**：
  1. 在根目录 `tsconfig.json` 的 `exclude` 中明确加入 `"frontend-vue3-tauri"` 与 `"taro-vue3-miniapp"`，让三套工程依赖完全隔离、互不污染（而 Vue3 + Tauri 端直接共享同一套 `src-tauri/` Rust SQLite v2 命令）；
  2. 在 `taro-vue3-miniapp/config/index.ts` 中按 `process.env.TARO_ENV === 'h5'` 动态分流输出目录（小程序 `dist/`，H5 `dist-h5/`），并在 H5 节点显式启用 `publicPath: './'` 相对路径与 `router: { mode: 'hash' }`。

### 坑 48：移动端 / 安卓 WebView 模态窗口 `100vh` 被地址栏裁切、小屏留白浪费与多页打印截断
- **现象**：1) 早期所有弹窗采用固定居中卡片（`max-w-2xl/4xl`、`max-h-[92vh]`），在手机和桌面端四周浪费大量空间，且在安卓/iOS 浏览器中 `100vh` 高度高于实际可视区，导致底部保存按钮被地址栏或手势条遮挡；2) 历史医案弹窗改为 `h-[100dvh]` 全屏后，若 `@media print` 没同步重置高度，A4 多页打印会被强行截成一页。
- **避坑解法**：
  1. 将全部 9 大主模态窗口与根容器统一切换为动态视口单位 `h-[100dvh]` / `min-h-[100dvh]` + `w-full max-w-none rounded-none`，图片灯箱同步切换为 `dvh`，完美贴合 Web、安卓、平板与电脑实际窗口大小；
  2. 在 `src/index.css` 的 `@media print` → `.print-modal-card` 中显式补充 `height: auto !important;`，确保多页病历 A4 打印自动完整展开不截断。

---

## 🤖 八、多模型 AI 接口管理与智能中医助手 (Multi-Model AI Integration)

> **注**：为满足广大中医师对不同大模型（Google Gemini、DeepSeek、硅基流动、千问、OpenAI 及自定义 OpenAI 兼容接口）的使用需求，本项目深度参考 Moodiary 架构内置了**多模型 AI 接口秘钥本地管理中心**。

### 1. 多模型接口配置与管理
- 点击顶部导航栏或 AI 助手内的 **【API设置】**，即可打开多模型秘钥管理弹窗。
- 支持自由**添加、编辑、切换、删除**多个 AI 接口。
- 预置并完美兼容：
  - **Google Gemini** (`gemini-4-hydrogen`, `gemini-4-neon`)
  - **DeepSeek** (`deepseek-chat`, `deepseek-reasoner`)
  - **硅基流动 SiliconFlow** (托管大模型)
  - **通义千问 Qwen** (阿里云 DashScope 兼容模式)
  - **自定义 OpenAI 兼容网关**。

### 2. 绝对安全：秘钥 100% 留本地，绝不上云
- 所有填写的 API Key 与网关地址均严格保存在客户端浏览器的 `LocalStorage` 中。
- **绝不参与任何云端加密同步（WebDAV / S3）**，也**绝不写入任何导出的 JSON/DOCX 备份文件**中，确保您的私人秘钥和数据绝对安全，绝无外泄风险。

### 3. 一键辨证与智能临床问答
- 在看诊表单中点击 **“✨ AI 智能辨证”** 或打开 **“AI助手”** 弹窗，系统会自动通过后端安全的代理服务（`/api/ai/analyze-case` / `/api/ai/chat`）调用您当前选中的模型，秒级生成专业的中医病机分析与辨证论治报告。

---

## 📄 九、授权与使用协议 (License)

本项目采用 **[非商业使用许可协议](./LICENSE)**（保留所有商业权利）：

- **允许**：个人学习、研究、学术交流及非营利性自用（需保留版权声明与本协议）。
- **禁止**：未经著作权人书面授权，严禁用于任何商业用途（包括但不限于出售、转售、搭建收费 SaaS 服务、商业化集成或盈利性运营）。
- **商业授权**：如需商用，请联系著作权人获取正式书面授权。

