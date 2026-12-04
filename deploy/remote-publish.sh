#!/usr/bin/env bash
# 在服务器上运行（由 GitHub Actions 自动部署调用，不需要手动执行）：
# 把已经上传到临时目录的新版本，换到正式网站目录，并更新、重启排行榜服务。
# 用法：bash remote-publish.sh <上传临时目录>
#   <上传临时目录>/site/    构建好的网站（out/ 的内容）
#   <上传临时目录>/server/  leaderboard.js 和 rules.js
set -euo pipefail

STAGE="${1:?缺少上传临时目录}"
WEB="${REMOTE_DIR:-/var/www/ditie}"
BACKEND="/opt/ditie"

# 装过服务器一键更新器（update-metro）时：用它记录的实际网站目录，并和它共用一把锁，
# 两边不会同时改网站。
CONF=/etc/ditie-updater.json
LOCK_DIR=/var/lib/ditie-updater
if [ -f "$CONF" ]; then
  WEB="$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["web_root"])' "$CONF")"
  BACKEND="$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1])).get("backend", "/opt/ditie"))' "$CONF")"
fi
if [ -d "$LOCK_DIR" ]; then
  exec 9>>"$LOCK_DIR/deploy.lock"
  if ! flock -w 120 9; then
    echo "服务器上正在运行 update-metro / rollback-metro，两分钟内没结束，这次自动部署先停下。" >&2
    exit 1
  fi
fi

if [ ! -f "$STAGE/site/index.html" ]; then
  echo "上传的网站不完整（没有 index.html），不替换线上网站。" >&2
  exit 1
fi

# 服务器没有 rsync 时自动安装（Ubuntu / Debian / CentOS）
if ! command -v rsync >/dev/null 2>&1; then
  (apt-get install -y rsync || yum install -y rsync) >/dev/null
fi

# 网站：--delay-updates 先把新文件全部传好，最后一下子换上去；--delete-delay 最后再删旧文件
mkdir -p "$WEB"
rsync -rlt --chmod=D755,F644 --delete-delay --delay-updates "$STAGE/site/" "$WEB/"
echo "网站已更新：$WEB"

# 排行榜服务：只有已经安装过（见 deploy/README.md 第 6 步）才更新、重启
if systemctl cat ditie-leaderboard >/dev/null 2>&1; then
  mkdir -p "$BACKEND"
  install -m 644 "$STAGE/server/leaderboard.js" "$BACKEND/leaderboard.js"
  install -m 644 "$STAGE/server/rules.js" "$BACKEND/rules.js"
  systemctl restart ditie-leaderboard
  sleep 2
  if curl -fsS --max-time 5 http://127.0.0.1:3210/api/health >/dev/null; then
    echo "排行榜服务已重启，运行正常"
  else
    echo "排行榜服务重启后检查不通过，请看：sudo journalctl -u ditie-leaderboard -n 50" >&2
    exit 1
  fi
else
  echo "排行榜服务还没安装，跳过（见 deploy/README.md 第 6 步）"
fi

rm -rf "$STAGE"
