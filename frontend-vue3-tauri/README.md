# 沐源医话 · Vue 3 + Vite + Tauri 2 前端工程

本目录提供与根目录 `src-tauri/` Rust 原生 SQLite v2 后端直接对接的 **Vue 3 + Vite + Tailwind v4 + Tauri 2** 前端工程，**与根目录 React 预览应用并行共存、互不影响**。

## 本地运行与对接 Tauri

```bash
cd frontend-vue3-tauri
npm install
npm run dev       # http://localhost:1420
npm run build     # 输出 frontend-vue3-tauri/dist（已启用 base: './'）
```

如需将 Tauri 桌面安装包的前端切换为本 Vue 3 工程：
将根目录 `src-tauri/tauri.conf.json` 中的：
- `build.beforeBuildCommand` 改为 `cd frontend-vue3-tauri && npm install && npm run build`
- `build.frontendDist` 改为 `../frontend-vue3-tauri/dist`
- `build.devUrl` 改为 `http://localhost:1420`

随后在根目录执行 `npx tauri build`（或通过 GitHub Actions 选择 `frontend=vue3` 手动触发构建）即可打包生成调用同一套原生 SQLite v2 + `assets/` 去重命令的桌面端与 Android 端。
