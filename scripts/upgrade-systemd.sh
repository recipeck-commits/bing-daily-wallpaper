#!/usr/bin/env bash
# 必应壁纸站 · 裸机（systemd）升级脚本
#
# 和 docker 上的 bing-upgrader 是同一件事的另一种形态：
# docker 那边由 sidecar 拉代码 + 重建镜像；没有 docker 的机器（比如 InstaBox）
# 就用这条命令：git 拉 main → npm ci → npm run build → 重启 systemd 服务。
#
# 用法（在服务器上）：
#   bash scripts/upgrade-systemd.sh
# 可用环境变量覆盖：SERVICE=bing-wallpaper PORT=3000
set -euo pipefail

cd "$(dirname "$0")/.."
SERVICE="${SERVICE:-bing-wallpaper}"
PORT="${PORT:-3000}"

echo "== 拉取 GitHub main =="
git fetch --prune origin main
git reset --hard FETCH_HEAD
SHA="$(git rev-parse --short=7 HEAD)"
echo "== 目标版本 $SHA =="

echo "== 安装依赖（npm ci）=="
npm ci --no-audit --no-fund

echo "== 构建（npm run build，期间线上可能短暂出现 500）=="
npm run build

echo "== 重启 $SERVICE =="
if sudo -n systemctl restart "$SERVICE" 2>/dev/null; then
  :
else
  systemctl --user restart "$SERVICE"
fi

for _ in $(seq 1 20); do
  code="$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:${PORT}/" || true)"
  if [ "$code" = "200" ]; then
    echo "== 升级完成 $SHA（HTTP 200）=="
    exit 0
  fi
  sleep 2
done

echo "!! 40 秒内没起来，看日志：sudo journalctl -u ${SERVICE} -n 50 --no-pager"
exit 1
