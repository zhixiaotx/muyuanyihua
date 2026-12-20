import React, { useState } from 'react';
import {
  X,
  Smartphone,
  Monitor,
  Globe,
  Shield,
  BookOpen,
  Search,
  Camera,
  FileDown,
  Stethoscope,
  Printer,
  CheckCircle2,
  AlertTriangle,
  Cloud,
  FileText,
  HelpCircle,
  Server,
  Layers,
} from 'lucide-react';
import appLogo from '../assets/images/muyuan_app_logo_1797516256213.jpg';

interface DeploymentGuideModalProps {
  onClose: () => void;
}

type GuideTab = 'manual' | 'cloudsync' | 'web' | 'windows' | 'android' | 'troubleshooting';

export const DeploymentGuideModal: React.FC<DeploymentGuideModalProps> = ({ onClose }) => {
  const [activeTab, setActiveTab] = useState<GuideTab>('manual');

  const tabs: { id: GuideTab; label: string; icon: React.ReactNode }[] = [
    { id: 'manual', label: '临床操作手册', icon: <BookOpen className="w-4 h-4" /> },
    { id: 'cloudsync', label: 'WebDAV 云同步配置', icon: <Cloud className="w-4 h-4" /> },
    { id: 'web', label: '全平台部署指南', icon: <Globe className="w-4 h-4" /> },
    { id: 'windows', label: 'Windows 电脑端', icon: <Monitor className="w-4 h-4" /> },
    { id: 'android', label: 'Android 安卓端', icon: <Smartphone className="w-4 h-4" /> },
    { id: 'troubleshooting', label: '遇坑排错手册', icon: <AlertTriangle className="w-4 h-4" /> },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4 overflow-y-auto">
      <div className="bg-white rounded-3xl max-w-4xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden border border-slate-100">
        {/* Header */}
        <div className="bg-emerald-900 text-white px-5 sm:px-6 py-4 flex items-center justify-between flex-shrink-0">
          <div className="flex items-center space-x-2.5 min-w-0">
            <img
              src={appLogo}
              alt="沐源医话应用图标"
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-lg object-cover border border-amber-300/40 shrink-0"
            />
            <div className="min-w-0">
              <h3 className="text-base sm:text-lg font-bold truncate">沐源医话 · 全端官方使用说明书与部署白皮书</h3>
              <p className="text-[11px] text-emerald-300 hidden sm:block">小白保姆级指南 · 坚果云 WebDAV 同步 · 八大格式含图导出 · 多平台零报错部署</p>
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
          {/* Privacy & Download Banner (Always visible) */}
          <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 space-y-2">
            <div className="flex items-center space-x-2 text-emerald-900 font-bold text-sm sm:text-base">
              <Shield className="w-5 h-5 text-emerald-700 shrink-0" />
              <span>100% 本地私密存储原则（离线可用 · 杜绝泄密）</span>
            </div>
            <p className="text-xs text-emerald-800 leading-relaxed">
              <strong>沐源医话</strong>采用纯前端本地持久化架构，所有患者档案、望闻问切记录、处方及<strong>舌苔照片/医院检查单</strong>均直接存入当前设备的 IndexedDB 数据库中，绝不上传至任何公开第三方服务器。<strong>即使断网也能毫秒级顺畅开方</strong>。
            </p>
            <div className="pt-2 flex flex-wrap items-center gap-2 border-t border-emerald-200/80">
              <span className="text-xs text-emerald-900 font-bold">官方操作手册独立文档：</span>
              <a
                href="./沐源医话操作手册说明书.html"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center space-x-1 px-2.5 py-1 bg-white hover:bg-emerald-100 text-emerald-900 text-xs rounded-lg border border-emerald-300 font-medium transition shadow-xs"
              >
                <FileText className="w-3.5 h-3.5 text-emerald-700" />
                <span>打开网页版 (.html)</span>
              </a>
              <a
                href="./沐源医话操作手册说明书.md"
                download="沐源医话操作手册说明书.md"
                className="inline-flex items-center space-x-1 px-2.5 py-1 bg-white hover:bg-emerald-100 text-emerald-900 text-xs rounded-lg border border-emerald-300 font-medium transition shadow-xs"
              >
                <FileDown className="w-3.5 h-3.5 text-emerald-700" />
                <span>下载 Markdown (.md)</span>
              </a>
              <a
                href="./沐源医话操作手册说明书.pdf"
                download="沐源医话操作手册说明书.pdf"
                className="inline-flex items-center space-x-1 px-2.5 py-1 bg-emerald-700 hover:bg-emerald-800 text-white text-xs rounded-lg font-medium transition shadow-xs"
              >
                <FileDown className="w-3.5 h-3.5" />
                <span>下载 PDF 说明书 (.pdf)</span>
              </a>
            </div>
          </div>

          {/* TAB 1: 临床操作手册 */}
          {activeTab === 'manual' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-sm space-y-2.5">
                  <div className="flex items-center space-x-2 text-emerald-900 font-bold">
                    <Search className="w-5 h-5 text-emerald-700 shrink-0" />
                    <h4>第一步：秒级检索与微信风名录</h4>
                  </div>
                  <ul className="text-xs text-slate-600 space-y-1.5 list-disc pl-4 leading-relaxed">
                    <li><strong>老患者秒查</strong>：首页顶栏输入姓名、拼音首字母（如 <code className="bg-slate-100 px-1 rounded">zs</code> 查张三）、手机号或病症标签秒级响应。</li>
                    <li><strong>微信通讯录极简卡片</strong>：首页卡片仅呈现头像与姓名，点击直达患者历史医案时间轴。</li>
                    <li><strong>手机一键回顶搜索</strong>：移动端点击底部 <strong>“检索档案”</strong>，自动回到首页并聚焦搜索框。</li>
                  </ul>
                </div>

                <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-sm space-y-2.5">
                  <div className="flex items-center space-x-2 text-emerald-900 font-bold">
                    <Stethoscope className="w-5 h-5 text-emerald-700 shrink-0" />
                    <h4>第二步：三段式开方与随手建档</h4>
                  </div>
                  <ul className="text-xs text-slate-600 space-y-1.5 list-disc pl-4 leading-relaxed">
                    <li><strong>随手建档不丢草稿</strong>：看诊写到一半发现未建档，在患者栏右侧直接点击 <strong>“+ 添加患者”</strong>，建档后自动回填，<strong>此前录入的四诊草稿 100% 完好保留</strong>！</li>
                    <li><strong>三大板块录入</strong>：四诊与病情、诊断与检查单、理法方药与调护医嘱分项清晰。</li>
                    <li><strong>经典方剂库加减</strong>：点击右上角或底部的 <strong>“经典方剂”</strong>，一键查阅伤寒金匮名方剂量配伍并带入处方。</li>
                  </ul>
                </div>

                <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-sm space-y-2.5">
                  <div className="flex items-center space-x-2 text-emerald-900 font-bold">
                    <Camera className="w-5 h-5 text-emerald-700 shrink-0" />
                    <h4>第三步：舌苔照片现场拍摄与智能防爆库</h4>
                  </div>
                  <ul className="text-xs text-slate-600 space-y-1.5 list-disc pl-4 leading-relaxed">
                    <li><strong>现场连拍 / 相册多选</strong>：点击“拍照 / 导入图片”，手机端自动调起后置摄像头对准患者舌苔直接拍照，电脑端可批量导入照片。</li>
                    <li><strong>Canvas 智能等比压缩</strong>：自动等比缩放至 1400 像素，在保留细微裂纹与齿痕细节的同时将单张体积压至 150KB，存数千份档案也毫无卡顿。</li>
                  </ul>
                </div>

                <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-sm space-y-2.5">
                  <div className="flex items-center space-x-2 text-emerald-900 font-bold">
                    <FileDown className="w-5 h-5 text-emerald-700 shrink-0" />
                    <h4>第四步：八大格式含图双向导出与恢复</h4>
                  </div>
                  <ul className="text-xs text-slate-600 space-y-1.5 list-disc pl-4 leading-relaxed">
                    <li><strong>八大格式全覆盖</strong>：支持 <code className="bg-slate-100 px-1 rounded">JSON / DOC / DOCX / XLSX / CSV / MD / TXT / HTML</code>，<strong>舌苔照片与检查单全程随文档导出恢复</strong>。</li>
                    <li><strong>Excel 3万字分片技术</strong>：彻底突破 Excel 单元格 32,767 字符上限，表格带图无损导入导出。</li>
                    <li><strong>单患者专属导出</strong>：在患者历史医案右上角可单独导出该患者病历发送微信留档。</li>
                  </ul>
                </div>
              </div>

              <div className="bg-white rounded-2xl p-4 border border-slate-200 flex items-start space-x-3">
                <Printer className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div className="text-xs text-slate-600 leading-relaxed">
                  <strong className="text-slate-800">标准 A4 医案打印：</strong>打开患者历史医案，点击右上角<strong>“打印医案”</strong>即可分页输出标准病历处方笺；手机端会自动弹出“打印 / 存为 PDF 助手”，一键将病历存为 PDF 或发送至无线打印机。
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: WebDAV 云端同步配置 */}
          {activeTab === 'cloudsync' && (
            <div className="space-y-4">
              <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-3">
                <div className="flex items-center space-x-2 text-slate-900 font-bold text-base">
                  <Cloud className="w-5 h-5 text-emerald-700" />
                  <h4>坚果云 (Jianguoyun) WebDAV 超详细配置指南（2 分钟完成）</h4>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  中医师在诊室电脑、出诊手机、家用平板之间切换看诊时，配置 WebDAV 即可实现双向增量加密自动合并：
                </p>

                <div className="space-y-2.5 text-xs text-slate-700">
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                    <div className="font-bold text-emerald-900">第 1 步：在坚果云后台生成 16 位独立应用密码</div>
                    <p>1. 电脑打开浏览器登录 <a href="https://www.jianguoyun.com" target="_blank" rel="noreferrer" className="text-emerald-700 underline font-semibold">坚果云官网 (jianguoyun.com)</a>；</p>
                    <p>2. 点击右上角您的<strong>账号名字</strong> → 选择 <strong>“账户信息”</strong>；</p>
                    <p>3. 点击左侧导航栏的 <strong>“安全选项”</strong>，页面往下拉找到 <strong>“第三方应用管理”</strong>；</p>
                    <p>4. 点击 <strong>“添加应用”</strong>，应用名称输入 <code className="bg-white px-1.5 py-0.5 rounded border border-slate-300">沐源医话</code>，点击 <strong>生成密码</strong>；</p>
                    <p>5. 界面会显示一段 16 位随机专属密码，<strong>点击复制保存</strong>（注意：此密码只显示一次）。</p>
                  </div>

                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                    <div className="font-bold text-emerald-900">第 2 步：在沐源医话中填写云同步设置</div>
                    <p>打开软件顶部右上角的 <strong>“云同步”</strong> 弹窗，协议选择 <strong>WebDAV</strong>，按如下内容输入：</p>
                    <ul className="list-disc pl-4 space-y-0.5">
                      <li><strong>服务器地址</strong>：<code className="bg-white px-1.5 py-0.5 rounded border border-slate-300">https://dav.jianguoyun.com/dav/</code></li>
                      <li><strong>登录账号</strong>：您的坚果云注册邮箱（如 <code className="text-slate-800">doctor@163.com</code>）</li>
                      <li><strong>应用密码</strong>：刚才在后台生成的 <strong>16 位专属应用密码</strong>（<strong className="text-red-700">严禁填写网页登录密码！</strong>）</li>
                      <li><strong>远端保存路径</strong>：<code className="bg-white px-1.5 py-0.5 rounded border border-slate-300">/沐源医话备份/</code></li>
                      <li><strong>端到端加密密码</strong>：自行设定一个仅您自己知晓的加密主密码（如 <code className="text-slate-800">MyTcmClinic2026!</code>）</li>
                    </ul>
                  </div>

                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                    <div className="font-bold text-emerald-900">第 3 步：开启加密并立即同步</div>
                    <p>勾选 <strong>“开启端到端加密 (AES-256-GCM)”</strong>，点击 <strong>“立即双向同步”</strong>。数据将在离开设备前由前端内存加密后再上传至网盘。</p>
                    <p>在手机或其他设备上输入完全相同的配置，即可一键将医案和照片全量镜像拉取！</p>
                  </div>
                </div>

                <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl space-y-1 text-xs text-emerald-900">
                  <div className="font-bold flex items-center space-x-1">
                    <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                    <span>时光机快照回滚与防“幽灵复活”机制：</span>
                  </div>
                  <p>• <strong>时光机快照</strong>：系统每次同步或导入前自动产生一份快照（最多保留 15 份），误删患者或误覆盖时可随时一键回滚。</p>
                  <p>• <strong>Tombstone 墓碑记录</strong>：引入分布式删除墓碑算法，在手机删除的患者同步时不会在电脑端再次“复活”。</p>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: 全平台部署指南 */}
          {activeTab === 'web' && (
            <div className="space-y-4">
              <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-3">
                <div className="flex items-center space-x-2 text-slate-900 font-bold text-base">
                  <Globe className="w-5 h-5 text-emerald-700" />
                  <h4>全平台部署白皮书（相对路径零 404）</h4>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  本项目核心在 <code className="bg-slate-100 px-1.5 py-0.5 rounded">vite.config.ts</code> 中配置了 <code className="bg-slate-100 px-1.5 py-0.5 rounded font-bold text-emerald-800">base: './'</code> 相对路径，确保在二级目录或任意平台上线绝无静态资源 404 白屏问题。
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-1.5">
                    <div className="font-bold text-emerald-800 flex items-center space-x-1">
                      <Layers className="w-4 h-4 text-emerald-700" />
                      <span>1. GitHub Pages (gh-pages 分支)</span>
                    </div>
                    <p className="text-slate-600 leading-relaxed">
                      流水线自动打包推送至 <code className="bg-white px-1 rounded">gh-pages</code> 分支。进入仓库 <strong>Settings → Pages</strong>，Source 选择 <strong>Deploy from a branch</strong>，Branch 选择 <strong>gh-pages</strong> 根目录即可。
                    </p>
                  </div>

                  <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-1.5">
                    <div className="font-bold text-emerald-800 flex items-center space-x-1">
                      <Cloud className="w-4 h-4 text-emerald-700" />
                      <span>2. Cloudflare Pages (全球加速)</span>
                    </div>
                    <p className="text-slate-600 leading-relaxed">
                      登录 Cloudflare，点击 <strong>Workers & Pages → Create Pages → Connect to Git</strong>，构建命令输入 <code className="bg-white px-1 rounded">npm install --legacy-peer-deps && npm run build</code>，输出目录填 <code className="bg-white px-1 rounded">dist</code>。
                    </p>
                  </div>

                  <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-1.5">
                    <div className="font-bold text-emerald-800 flex items-center space-x-1">
                      <Globe className="w-4 h-4 text-emerald-700" />
                      <span>3. Vercel & Netlify (10秒上线)</span>
                    </div>
                    <p className="text-slate-600 leading-relaxed">
                      导入 GitHub 仓库，Install Command 填 <code className="bg-white px-1 rounded">npm install --legacy-peer-deps</code>，构建命令保持 <code className="bg-white px-1 rounded">npm run build</code>，输出目录为 <code className="bg-white px-1 rounded">dist</code>，点击 Deploy 即可。
                    </p>
                  </div>

                  <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-1.5">
                    <div className="font-bold text-emerald-800 flex items-center space-x-1">
                      <Server className="w-4 h-4 text-emerald-700" />
                      <span>4. Linux VPS / Nginx / 虚拟主机</span>
                    </div>
                    <p className="text-slate-600 leading-relaxed">
                      在本地执行 <code className="bg-white px-1 rounded">npm run build</code>，将生成的 <code className="bg-white px-1 rounded">dist/</code> 全部内容通过 FTP 或宝塔上传至网站根目录即可直接运行。
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: Windows 电脑端 */}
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
                    <p>3. 勾选“创建桌面快捷方式”，以后直接双击桌面“沐源医话”图标即可独立运行，支持 <code className="bg-white px-1 rounded">Ctrl + P</code> 直接打印。</p>
                  </div>

                  <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
                    <div className="font-bold text-slate-900">方式二：GitHub Releases 便携版压缩包（x32 / x64）</div>
                    <p>1. 前往仓库 <strong>Releases</strong> 页面下载对应系统位数的压缩包：<code className="bg-white px-1 rounded">muyuan-yihua-v1.0.x-windows-x64-portable.zip</code>（64位）或 <code className="bg-white px-1 rounded">muyuan-yihua-v1.0.x-windows-x32-portable.zip</code>（32位）。</p>
                    <p>2. 解压至任意文件夹或 U 盘，包内自带专属图标与 <code className="bg-white px-1 rounded">启动沐源医话.bat</code>，双击即可在完全断网的诊室电脑中独立运行。</p>
                  </div>

                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl flex items-start space-x-2 text-amber-900">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <strong>Windows 端数据防丢失提醒：</strong>切勿随意使用“清理软件”清空浏览器网站数据；建议每周点击 <strong>“数据备份”</strong> 导出一次 <strong>JSON 备份</strong> 存入 D 盘或 U 盘。
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: Android 安卓端 */}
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
                    <p>• <strong>原生 APK 安装</strong>：在 GitHub Releases 下载自动构建的 <code className="bg-white px-1 rounded">muyuan-yihua-v1.0.x-android.apk</code> 传至手机安装，桌面自动显示翡翠金葫芦原生图标，名称为 <strong>沐源医话</strong>。</p>
                    <p>• <strong>免安装包快捷安装</strong>：使用手机 Chrome / Safari 浏览器打开网页，点击 <strong>“添加到主屏幕”</strong> 即可全屏运行。</p>
                  </div>

                  <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
                    <div className="font-bold text-slate-900">安卓端单手高效看诊、原生导出与多端云同步指南</div>
                    <p>1. <strong>底部常驻五等分网格</strong>：提供 <strong>检索档案</strong>、<strong>新建患者</strong>、<strong>开方看诊</strong>（中心大圆钮）、<strong>经典方剂</strong>、<strong>多端备份</strong>，单手触达。</p>
                    <p>2. <strong>彻底消除底部横向滑块</strong>：全站锁死水平溢出，小屏手机单指滑动绝不左右晃动。</p>
                    <p>3. <strong>现场直拍舌象与检查单</strong>：调起手机后置摄像头直接拍照，前端 Canvas 自动等比压缩至 ~150KB 后存入 IndexedDB。</p>
                    <p>4. <strong>安卓 APK 原生八大格式导出</strong>：在 APK 内导出时自动写入手机 <code className="bg-white px-1 rounded">文档 (Documents) / 沐源医话/</code>，并自动调起系统分享菜单发送至微信或 WPS。</p>
                    <p>5. <strong>WebDAV / S3 云端自动同步</strong>：在手机端输入与电脑端相同的 WebDAV 配置，出诊期间随时双向同步最新医案。</p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 6: 遇坑排错手册 */}
          {activeTab === 'troubleshooting' && (
            <div className="space-y-4">
              <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-3">
                <div className="flex items-center space-x-2 text-slate-900 font-bold text-base">
                  <AlertTriangle className="w-5 h-5 text-amber-600" />
                  <h4>开发与部署遇坑避坑指南 (Troubleshooting)</h4>
                </div>
                <div className="space-y-3 text-xs text-slate-600 leading-relaxed">
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                    <strong className="text-slate-900">1. 子目录或 GitHub Pages 部署 404 白屏</strong>
                    <p>解法：必须在 <code className="bg-white px-1 rounded">vite.config.ts</code> 配置 <code className="bg-white px-1 rounded">base: './'</code> 相对路径，绝不能使用默认绝对路径 <code className="bg-white px-1 rounded">/</code>。</p>
                  </div>

                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                    <strong className="text-slate-900">2. 坚果云 WebDAV 报 401 Unauthorized 权限错误</strong>
                    <p>解法：切勿填写坚果云网站登录密码！必须在坚果云网页版“安全选项”中生成专门的 16 位第三方应用密码。</p>
                  </div>

                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                    <strong className="text-slate-900">3. 手机拍照撑爆浏览器存储 (QuotaExceededError)</strong>
                    <p>解法：在前端利用 Canvas 进行等比压缩（最长边 1400px，JPEG 0.82 质量），单张体积从 10MB 降至 150KB，既清晰又防爆库。</p>
                  </div>

                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                    <strong className="text-slate-900">4. Excel (.xlsx) 导出包含 Base64 图片时报错崩溃</strong>
                    <p>解法：Excel 单元格最多支持 32,767 字符，系统内置 30,000 字符切片分表算法并在导入时无损重组还原。</p>
                  </div>

                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                    <strong className="text-slate-900">5. 导出文件名在 Windows 电脑提示无效文件名</strong>
                    <p>解法：文件名禁止包含英文冒号 <code className="bg-white px-1 rounded">:</code>，系统已自动格式化为合规的 <code className="bg-white px-1 rounded">2026-12-17 15-55-00</code> 格式。</p>
                  </div>

                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                    <strong className="text-slate-900">6. 移动端底部横向晃动或右侧原生粗滑块影响视觉</strong>
                    <p>解法：全局配置 <code className="bg-white px-1 rounded">overflow-x: hidden !important</code> 与 <code className="bg-white px-1 rounded">scrollbar-width: none !important</code>，彻底隐藏所有滑块。</p>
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
