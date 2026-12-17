import React, { useState } from 'react';
import {
  X,
  Smartphone,
  Monitor,
  Globe,
  Shield,
  WifiOff,
  BookOpen,
  Search,
  Camera,
  FileDown,
  Stethoscope,
  Printer,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';

interface DeploymentGuideModalProps {
  onClose: () => void;
}

type GuideTab = 'manual' | 'web' | 'windows' | 'android';

export const DeploymentGuideModal: React.FC<DeploymentGuideModalProps> = ({ onClose }) => {
  const [activeTab, setActiveTab] = useState<GuideTab>('manual');

  const tabs: { id: GuideTab; label: string; icon: React.ReactNode }[] = [
    { id: 'manual', label: '软件操作说明书', icon: <BookOpen className="w-4 h-4" /> },
    { id: 'web', label: 'Web 网页端', icon: <Globe className="w-4 h-4" /> },
    { id: 'windows', label: 'Windows 电脑端', icon: <Monitor className="w-4 h-4" /> },
    { id: 'android', label: 'Android 安卓端', icon: <Smartphone className="w-4 h-4" /> },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4 overflow-y-auto">
      <div className="bg-white rounded-3xl max-w-4xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden border border-slate-100">
        {/* Header */}
        <div className="bg-emerald-900 text-white px-5 sm:px-6 py-4 flex items-center justify-between flex-shrink-0">
          <div className="flex items-center space-x-2.5 min-w-0">
            <BookOpen className="w-5 h-5 text-amber-300 shrink-0" />
            <div className="min-w-0">
              <h3 className="text-base sm:text-lg font-bold truncate">沐源医话 · 软件使用说明书（Win / Android / Web）</h3>
              <p className="text-[11px] text-emerald-300 hidden sm:block">全端操作指南 · 离线存储安全说明 · 多平台部署安装手册</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-emerald-300 hover:text-white p-1.5 rounded-lg transition shrink-0"
            aria-label="关闭说明书"
          >
            <X className="w-5 h-5 sm:w-6 sm:h-6" />
          </button>
        </div>

        {/* Tab Switcher */}
        <div className="bg-emerald-950/5 border-b border-slate-200 px-3 sm:px-6 py-2.5 flex flex-wrap gap-1.5 sm:gap-2 flex-shrink-0">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                activeTab === tab.id
                  ? 'bg-emerald-800 text-white shadow-sm'
                  : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-5 text-sm text-slate-700 bg-slate-50">
          {/* Privacy Banner (Always visible) */}
          <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 space-y-1.5">
            <div className="flex items-center space-x-2 text-emerald-900 font-bold text-sm sm:text-base">
              <Shield className="w-5 h-5 text-emerald-700 shrink-0" />
              <span>本地私密存储原则（100% 离线可用）</span>
            </div>
            <p className="text-xs text-emerald-800 leading-relaxed">
              <strong>沐源医话</strong>采用纯前端本地持久化架构，您的所有患者档案、望闻问切记录、处方及<strong>舌苔照片/医院检查单</strong>均只保存在当前设备的本地存储中，绝不上传至第三方云端服务器。<strong>断网环境同样毫秒级流畅使用</strong>。
            </p>
          </div>

          {/* TAB 1: 软件核心操作说明书 */}
          {activeTab === 'manual' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-sm space-y-2.5">
                  <div className="flex items-center space-x-2 text-emerald-900 font-bold">
                    <Search className="w-5 h-5 text-emerald-700 shrink-0" />
                    <h4>第一步：极速检索与一键建档</h4>
                  </div>
                  <ul className="text-xs text-slate-600 space-y-1.5 list-disc pl-4 leading-relaxed">
                    <li><strong>老患者秒查</strong>：首页搜索框输入姓名、拼音首字母（如 <code className="bg-slate-100 px-1 rounded">zsf</code>）、手机号或病症标签即可实时筛选。</li>
                    <li><strong>手机直达搜索</strong>：手机端点击底部导航栏最左侧 <strong>“检索档案”</strong>，自动回到首页并定位聚焦搜索输入框。</li>
                    <li><strong>新患者建档</strong>：输入新姓名未命中时，直接点击 <strong>“+ 新建并立即开诊”</strong> 即可完成建档并跳转开方页。</li>
                  </ul>
                </div>

                <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-sm space-y-2.5">
                  <div className="flex items-center space-x-2 text-emerald-900 font-bold">
                    <Stethoscope className="w-5 h-5 text-emerald-700 shrink-0" />
                    <h4>第二步：四诊结构化与自定义录入</h4>
                  </div>
                  <ul className="text-xs text-slate-600 space-y-1.5 list-disc pl-4 leading-relaxed">
                    <li><strong>望闻问切四诊</strong>：内置面色、舌质、舌苔、脉象等结构化字段，勾选或键入即可。</li>
                    <li><strong>模块自由扩展</strong>：望诊、闻诊、问诊、切诊及处方区下方均设有 <strong>“自定义补充内容”</strong> 输入框，可自由补充任何个性化临床体征与随记。</li>
                    <li><strong>经典方剂加减</strong>：点击右上角或底部 <strong>“经典方剂”</strong> 可随时查阅名方组成并快速拟方加减克数。</li>
                  </ul>
                </div>

                <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-sm space-y-2.5">
                  <div className="flex items-center space-x-2 text-emerald-900 font-bold">
                    <Camera className="w-5 h-5 text-emerald-700 shrink-0" />
                    <h4>第三步：舌苔照与检查单本地留存</h4>
                  </div>
                  <ul className="text-xs text-slate-600 space-y-1.5 list-disc pl-4 leading-relaxed">
                    <li><strong>现场拍照 / 本地导入</strong>：在看诊表单底部图片区，手机点击可直接调起后置摄像头现场拍摄患者舌象、脉案或化验单；电脑端可直接选择本地文件夹图片批量导入。</li>
                    <li><strong>历史高清回溯</strong>：在“历史医案”时间轴中，点击任意照片缩略图即可高清放大查看；点击 <strong>“修改此医案”</strong> 可随时补录或调整历史内容。</li>
                  </ul>
                </div>

                <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-sm space-y-2.5">
                  <div className="flex items-center space-x-2 text-emerald-900 font-bold">
                    <FileDown className="w-5 h-5 text-emerald-700 shrink-0" />
                    <h4>第四步：8大格式含图导出与跨端恢复</h4>
                  </div>
                  <ul className="text-xs text-slate-600 space-y-1.5 list-disc pl-4 leading-relaxed">
                    <li><strong>多格式含图导出</strong>：点击 <strong>“数据备份”</strong> 支持导出 <code className="bg-slate-100 px-1 rounded">JSON / DOC / DOCX / XLSX / CSV / MD / TXT / HTML</code> 八大格式，舌苔与检查单图片全程随文档同步导出。</li>
                    <li><strong>自动精准时间戳</strong>：所有导出文件名自动附带本地年月日时分秒（如 <code className="bg-slate-100 px-1 rounded">2026-12-17 15-55-05</code>），方便诊所按时间归档。</li>
                    <li><strong>导入与合并/覆盖</strong>：上传任意上述格式文件即可连同图片一并恢复，支持“合并追加”或“覆盖恢复”。</li>
                  </ul>
                </div>
              </div>

              <div className="bg-white rounded-2xl p-4 border border-slate-200 flex items-start space-x-3">
                <Printer className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div className="text-xs text-slate-600 leading-relaxed">
                  <strong className="text-slate-800">临床病历打印技巧：</strong>打开任意患者的“历史医案”弹窗，点击右上角<strong>“打印病历”</strong>即可生成整洁的临床处方笺视图；如需在 Word / WPS 中进一步编辑排版并打印带舌苔照片的病历，推荐导出 <strong>DOCX 文档</strong> 或 <strong>DOC 文档</strong>。
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: Web 网页端指南 */}
          {activeTab === 'web' && (
            <div className="space-y-4">
              <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-3">
                <div className="flex items-center space-x-2 text-slate-900 font-bold text-base">
                  <Globe className="w-5 h-5 text-emerald-700" />
                  <h4>Web 网页端使用与 PWA 离线安装</h4>
                </div>
                <ol className="text-xs text-slate-600 space-y-2 list-decimal pl-4 leading-relaxed">
                  <li><strong>浏览器支持</strong>：全面适配 Chrome、Microsoft Edge、Safari、Firefox、360极速等现代浏览器。</li>
                  <li><strong>PWA 一键安装为独立应用</strong>：在 Chrome / Edge 地址栏右侧点击 <strong>“安装沐源医话”</strong>（或浏览器菜单 → “应用” → “安装此站点为应用”），即可在桌面生成图标，以无地址栏的原生窗口模式运行。</li>
                  <li><strong>断网离线使用</strong>：安装或加载一次后，即使拔掉网线或诊所网络中断，本地已存患者档案、历史医案和图片均可正常新建、修改与导出。</li>
                </ol>
              </div>

              <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-3">
                <div className="flex items-center space-x-2 text-slate-900 font-bold text-base">
                  <WifiOff className="w-5 h-5 text-emerald-700" />
                  <h4>Web 静态部署说明（相对路径零 404）</h4>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  本项目已配置 <code className="bg-slate-100 px-1.5 py-0.5 rounded">base: './'</code> 相对路径构建，可直接免费部署到以下平台：
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                    <strong className="text-emerald-800">GitHub Pages（gh-pages 分支）</strong>
                    <p className="text-slate-500 mt-1">推送代码后自动打包 <code className="text-slate-700">dist/</code> 至 <code className="text-slate-700">gh-pages</code> 分支即可访问。</p>
                  </div>
                  <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                    <strong className="text-emerald-800">Cloudflare / Vercel / Netlify</strong>
                    <p className="text-slate-500 mt-1">关联仓库，构建命令填 <code className="text-slate-700">npm run build</code>，输出目录填 <code className="text-slate-700">dist</code>。</p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: Windows 电脑端指南 */}
          {activeTab === 'windows' && (
            <div className="space-y-4">
              <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-3">
                <div className="flex items-center space-x-2 text-slate-900 font-bold text-base">
                  <Monitor className="w-5 h-5 text-emerald-700" />
                  <h4>Windows 电脑端（Win10 / Win11 / x32 & x64）使用指南</h4>
                </div>
                <div className="space-y-3 text-xs text-slate-600 leading-relaxed">
                  <div className="p-3.5 bg-emerald-50/70 border border-emerald-200 rounded-xl space-y-1.5">
                    <div className="font-bold text-emerald-900 flex items-center space-x-1.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                      <span>方式一：Edge / Chrome 一键生成桌面客户端（最推荐）</span>
                    </div>
                    <p>1. 使用 Windows 自带 Edge 或 Chrome 浏览器打开本系统网址。</p>
                    <p>2. 点击地址栏最右侧的 <strong>“应用可用 / 安装”</strong> 图标，或右上角菜单 <code className="bg-white px-1 rounded">···</code> → <strong>应用</strong> → <strong>将此站点安装为应用</strong>。</p>
                    <p>3. 勾选“创建桌面快捷方式”，以后直接双击桌面“沐源医话”图标即可像普通软件一样打开，大屏双栏展示四诊与处方，支持 <code className="bg-white px-1 rounded">Ctrl + P</code> 直接打印。</p>
                  </div>

                  <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
                    <div className="font-bold text-slate-900">方式二：GitHub Releases 便携版压缩包（x32 / x64）</div>
                    <p>1. 前往仓库 <strong>Releases</strong> 页面下载对应系统位数的压缩包：<code className="bg-white px-1 rounded">tcm-ehr-windows-x64-portable.zip</code>（64位）或 <code className="bg-white px-1 rounded">tcm-ehr-windows-x32-portable.zip</code>（32位）。</p>
                    <p>2. 解压至任意文件夹或 U 盘，在解压目录中运行轻量本地静态服务（如 <code className="bg-white px-1 rounded">npx serve .</code> 或配置任意本地 Web 容器）打开，即可在完全无外网的诊室电脑中独立运行。</p>
                  </div>

                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl flex items-start space-x-2 text-amber-900">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <strong>Windows 端数据防丢失提醒：</strong>切勿随意使用“清理浏览器缓存/隐私清理工具”勾选清空站点数据；建议每周或每天下班前点击顶部 <strong>“数据备份”</strong> 导出一次 <strong>JSON 备份</strong> 或 <strong>DOCX / XLSX 含图文档</strong> 存入 D 盘或 U 盘。
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: Android 安卓端指南 */}
          {activeTab === 'android' && (
            <div className="space-y-4">
              <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-3">
                <div className="flex items-center space-x-2 text-slate-900 font-bold text-base">
                  <Smartphone className="w-5 h-5 text-emerald-700" />
                  <h4>Android 安卓手机 / 平板端安装与临床操作说明书</h4>
                </div>
                <div className="space-y-3 text-xs text-slate-600 leading-relaxed">
                  <div className="p-3.5 bg-emerald-50/70 border border-emerald-200 rounded-xl space-y-1.5">
                    <div className="font-bold text-emerald-900 flex items-center space-x-1.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                      <span>安装方法：原生 APK 安装包 或 桌面快捷 App</span>
                    </div>
                    <p>• <strong>原生 APK 安装</strong>：在 GitHub Releases 下载自动构建的 <code className="bg-white px-1 rounded">app-debug.apk</code> 传至手机，允许“安装未知来源应用”后即可安装使用，桌面图标名称为 <strong>沐源医话</strong>。</p>
                    <p>• <strong>免安装包快捷安装</strong>：使用手机 Chrome / Edge / 夸克等浏览器打开网页，点击菜单 <strong>“添加到主屏幕 / 安装应用”</strong>，即可全屏运行。</p>
                  </div>

                  <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
                    <div className="font-bold text-slate-900">安卓端单手高效看诊指南</div>
                    <p>1. <strong>底部常驻导航栏</strong>：手机屏幕最下方固定提供 5 个单手快捷按钮——<strong>检索档案</strong>（直达搜索框）、<strong>新建患者</strong>、<strong>开方看诊</strong>（中心大圆钮）、<strong>经典方剂</strong>、<strong>多端备份</strong>。</p>
                    <p>2. <strong>纯垂直单页防误滑</strong>：已彻底移除移动端底部横向滑块，小屏手机也不会左右晃动。</p>
                    <p>3. <strong>现场直拍舌象与检查单</strong>：看诊页点击 <strong>“拍照 / 导入图片”</strong> 会自动调起手机后置摄像头，拍完即存本地，不走公网。</p>
                    <p>4. <strong>手机与电脑互通医案</strong>：手机拍完舌苔照后，点右下角 <strong>“多端备份”</strong> 导出 <code className="bg-white px-1 rounded">JSON</code> 或 <code className="bg-white px-1 rounded">DOCX / XLSX</code> 文件发到微信/电脑，电脑端导入即可同步显示照片与四诊病历。</p>
                  </div>

                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl flex items-start space-x-2 text-amber-900">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <strong>换手机或卸载前必看：</strong>由于数据存储在手机本地沙盒中，<strong>卸载 APK 或清除浏览器数据会清空本地医案</strong>！更换新手机前请先点击底部 <strong>“多端备份” → “JSON 备份”</strong> 导出完整含图档案，并在新手机上通过“解析并导入”一键还原。
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
