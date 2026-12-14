# 地铁冲冲冲！ · Metro Rush

驾驶合肥地铁，沿七条线探索车站、护送乘客、练习精准停车。可用触控、鼠标、键盘或标准手柄。

![主界面](docs/screens/title.webp)

## 开始游戏

[下载离线试玩快照 · 2.2 MiB](https://github.com/wwfhbz/nextjs-project/raw/refs/heads/codex/metro-rush-steam/docs/MetroRush-offline.zip) · 基于 `e75d87d`。完整解压后用桌面浏览器打开 `MetroRush.html`。排行榜只保存在本机。浏览器可能隔离不同本地文件的存储，请在移动文件前先导出进度。受管设备若禁止打开本地网页，使用下方本地运行方式。

- **开始游戏** 从第一次发车开始，绿灯后按住 W 或 ↑ 加速。进站时根据菱形预测标记按 S、↓ 或空格制动。停车后按 Enter 关门和继续，B 或 H 响应事件，Esc 暂停。高手线路没有预测提示。
- **自由驾驶** 支持轮流双人赛。选择线路后向下找到单站特训，可交换方向、重复练习、查看个人最佳停车误差。
- **游戏设置** 可分别调节提示、轨道和报站音量。使用进度导出和导入在网页、桌面版之间转移存档。导入会替换现有进度，请先导出原档。

![驾驶台](docs/screens/cab.webp)

## 本地运行

建议 Node 24 和 Yarn Classic。开发模式运行以下命令。

```sh
yarn install --frozen-lockfile
yarn dev
```

静态版运行 `yarn build` 和 `yarn start`，使用 Python 3 在本机 3102 端口提供 out。完整检查在 Linux 运行，需 Python 3、Git、Chromium。可设置 CHROMIUM_PATH 或用 `yarn playwright install chromium` 获取测试浏览器。

```sh
npm run check
cd desktop
npm ci --ignore-scripts
npm run pack
npm run pack:linux
```

Windows 打包目录中的 MetroRush.exe 和 Linux 打包目录中的 MetroRush 需要同目录资源。F11 切换全屏。详细说明见 [桌面构建和测试](desktop/README.md) 与 [升级验收](docs/ACCEPTANCE.md)。

## 多媒体验收

在导出页面测试时指定已有目录 METRO_REPORT，可保存实际行车、接近停车标和站台结算截图。用 `python3 scripts/media.py recording.webm` 检查本机录屏的音视频轨、帧时间差、音量和静音区段。需 FFmpeg 与 ffprobe。可追加 `--storyboard shots.json`，按顺序提供含 start、end 秒数及可选 note 的对象数组，标出分镜时间空档或重叠。对照画面复核角色、运动连续性、字幕和音画同步。该脚本不会上传或生成视频。

`gaps` 记录超过 100 ms 的帧间隔。`audio_gaps` 记录第一条音轨中相邻数据包之间超过 100 ms 的时间空档。遇到缺少时间信息的包时，`audio_timing_unknown` 会增加。录制器有时会跳过静音段，建议结合实际画面和声音复核。
