# 地铁冲冲冲 · 离线桌面版

游戏由 Electron 直接读取 Next 14 静态导出。无需本地 HTTP 服务、Node 运行环境或 Steam 登录。窗口初始为 1280 × 800，可以调整大小，F11 切换全屏。重复启动会聚焦原窗口。关窗或 Alt+F4 会直接退出，驾驶中的未结算成绩会丢失。

## 从仓库根目录打包

建议 Node 24 LTS 和 npm。先用前端现有流程生成最新的 `out/index.html` 和 `out/_next/`。下列命令只安装桌面工具，并将当前导出复制进包。

```sh
cd desktop
npm ci --ignore-scripts
npm test
npm run pack
```

| 目标 | 一键打包及校验 | 可移植目录内的程序 |
| --- | --- | --- |
| Windows x64 | `npm run pack` | `dist/MetroRush-win32-x64/MetroRush.exe` |
| Linux x64 | `npm run pack:linux` | `dist/MetroRush-linux-x64/MetroRush` |

可在 Linux 上直接交叉构建 Windows 包。复制整个目标目录，保留资源、运行库、语言包和许可证。重新打包会覆盖同目标的旧产物。切换目录或更新前先退出游戏。Linux 需可用的图形会话、GTK、NSS、音频库和 Chromium 沙箱支持，保留可执行权限。

- 默认读 `../out`。分离工作树可用 `METRO_OUT=/workspace/metro/out npm run pack`。图标始终来自本仓库的 `../public/icon-512.png`，构建时生成 Windows 多尺寸 ICO。
- 首次构建需从 GitHub 下载对应平台的 Electron 官方 ZIP。代理环境建议 Node 24.5 以上并设置 `HTTPS_PROXY`。缓存路径为 `.cache/zips/electron-v45.7.0-win32-x64.zip` 或同名的 `linux` 版本。可预置 ZIP，每次打包都会对照锁定的 Electron npm 包检查 SHA-256。保留依赖及对应 ZIP 后可以断网打包。
- 构建会从导出目录旁的 `node_modules` 读取前端许可证。发布前处理所有缺失提示，核对新增素材和第三方依赖的许可。定期更新 Electron 稳定版、锁文件并重新测试。

## 前端接口与存档

入口固定为 `metro://game/`，站内绝对路径从导出根目录解析。前端可在发起请求前判断环境。

```js
const desktop = typeof location !== "undefined" && location.protocol === "metro:";
```

桌面端只读写本机榜，跳过联网查询、上传和网页离开确认。已有域名白名单也会排除主机 `game`。桌面主进程拒绝 `/api/`，并处理网页仍然注册了 `beforeunload` 的情况。没有 preload、IPC 或注入的全局对象。游戏内页面切换可继续使用 React 状态和 History API。

`localStorage` 使用默认持久会话，关窗时刷新存储。Windows 存在 `%APPDATA%\MetroRush`，Linux 通常在 `~/.config/MetroRush` 或 `$XDG_CONFIG_HOME/MetroRush`。移动安装目录不会移动存档。保持产品名、协议、主机和前端存档键稳定。不同操作系统用户独立，同一系统用户下的 Steam 账号共用该配置。备份前先退出程序。

## 验证

```sh
npm test
npm audit
npm run verify
npm run verify -- linux
npm run smoke
```

- `npm test` 可单独运行，覆盖路径穿越、编码、Windows 特殊路径、来源、请求方法、404 和 CSP。审计只针对桌面锁文件。
- `verify` 需要先打包对应目标。检查 Electron 版本、安全开关、ASAR 文件摘要和允许的内容、入口资源及图标。Windows 还检查 x64 PE 和嵌入的 ASAR 摘要。Linux 没有同等的运行时 ASAR 完整性强制校验。
- `smoke` 需已构建本机 x64 目标和可用图形桌面。用同版官方 Electron 加载刚打包的 ASAR，在临时配置目录启动两次，验证 Next 加载、本地字体、资源、Chromium 网络日志中无 HTTP(S) 或 WebSocket 请求、离线策略、禁止弹窗和跳转、F11、存档及带退出拦截的关闭。测试观察代码留在包外。该测试不覆盖成品启动器、签名或 Steam。
- 网页运行在隔离且启用沙箱的渲染进程。CSP 只允许本地脚本，样式允许 React 所需的行内样式。主进程限制协议、下载、权限与导航。只放行本地 PNG 海报和指定文件名的 JSON 进度导出。不要关闭沙箱或 Web 安全。
- 在两种目标系统上分别用成品启动，断网试玩今日挑战并结算，重启检查本机榜、进度和音量，检查全屏、重复启动、驾驶中退出及海报保存。用系统网络监视工具检查游戏进程是否尝试联网。操作系统语音包的可用性取决于本机配置。

## Steam 使用

1. 本机试用时在 Steam 的“添加非 Steam 游戏”中选择目标程序，起始目录设为程序所在目录，启动参数留空。
2. Steamworks 为 Windows 和 Linux 各设对应系统的 depot，内容根目录选上表中对应的整个可移植目录。启动配置分别填写相对路径 `MetroRush.exe`、`MetroRush`，选择对应系统和 x64 架构，工作目录为安装根目录。不要混入构建缓存、源代码或用户资料。
3. 先在私有测试分支验证干净安装、升级保档、离线启动、覆盖层、不同分辨率和退出后 Steam 状态。Windows 包未签名，按发布流程在打包后签名并复核。不要在签名后再改 EXE。
4. 本版没有 Steamworks SDK、Steam 排行榜、成就或云存档。避免直接同步 Chromium 的配置目录或 LevelDB。后续如接入云存档，建议先实现按 Steam 用户区分的独立存档文件和冲突处理。
