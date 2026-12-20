# 沐源医话 · Taro Vue3 跨端工程（微信小程序 + H5）

本目录是**完全独立**的 `Taro 3.6 + Vue 3 + TypeScript` 子工程，**一份代码同时编译输出微信小程序与移动端 H5**，与根目录的桌面/网页主工程互不干扰。

## 快速启动

```bash
cd taro-vue3-miniapp
npm install

# 1. 开发调试微信小程序（输出至 dist/）
npm run dev:weapp
# 然后用「微信开发者工具」打开本目录 taro-vue3-miniapp/ 即可预览

# 2. 打包生产微信小程序
npm run build:weapp

# 3. 开发调试 H5 网页（输出至 dist-h5/）
npm run dev:h5

# 4. 打包生产 H5（已启用 publicPath: './' 与 hash 路由，支持任意子路径托管）
npm run build:h5
```

## 目录说明

- `config/index.ts`：同时配置 `weapp`（输出 `dist/`）与 `h5`（相对路径 `publicPath: './'`、hash 路由、输出 `dist-h5/`）
- `project.config.json`：微信开发者工具工程配置（上传前将 `touristappid` 替换为自己的小程序 AppID）
- `src/utils/storage.ts`：统一本地存储适配层（小程序将图片落盘至 `wx.env.USER_DATA_PATH/assets/`，H5 自动降级 `localStorage`）
- `src/pages/index/`：患者档案检索与快速建档
- `src/pages/consult/`：看诊记录（图片在上/文字在下）、处方用药、独立患者备注
- `src/pages/formulas/`：经典经方预览与自拟方录入
- `src/pages/backup/`：存储状态查看、JSON 备份导出与导入恢复
