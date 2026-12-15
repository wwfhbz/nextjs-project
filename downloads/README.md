# 地铁冲冲冲 · 网页音乐版

两份压缩包对应 [062b6d1](https://github.com/wwfhbz/nextjs-project/commit/062b6d1ade1199bd526230c461761e0e67982626)。两首原创配乐已包含在内，可在游戏设置里切换试听。

- [离线试玩包](https://github.com/wwfhbz/nextjs-project/raw/refs/heads/codex/metro-web-music/downloads/MetroRush-Music-062b6d1.zip) 完整解压后，用浏览器打开 MetroRush.html。音乐、字体、脚本和画面均内嵌。本机榜与正式网站进度独立。移动文件或切换设备前请导出存档。
- [网页版部署包](https://github.com/wwfhbz/nextjs-project/raw/refs/heads/codex/metro-web-music/downloads/MetroRush-Web-062b6d1.zip) 来自 Node 20 生产构建。解压后以含 index.html、_next、music 的目录作为静态网站根目录。保留原站 /api/ 的转发和排行榜数据，更新前先备份站点文件。原站部署步骤见 [维护手册](../deploy/README.md)。

本地 38 项游戏和声音测试、27 项部署回归通过。浏览器跑通首关、单站练习、存档导入导出和双曲目解码，验证静音、音量记忆、暂停续播及断网重试。另对解压后的两个包实测。GitHub [构建记录](https://github.com/wwfhbz/nextjs-project/actions/runs/49499345838) 中，服务器设置不完整，上传及生产验证被跳过。压缩包校验值见 [SHA256SUMS](SHA256SUMS)。
