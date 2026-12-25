#!/bin/sh
# 必应壁纸站 · 升级执行器（sidecar 容器里跑的循环）
#
# 触发方式：后台「版本与升级」页点『立即升级』→ Web 容器写 data/upgrade/request.json
# 本脚本每 2 秒看一次，发现请求就：git 拉 main → docker compose 重建 wallpaper → 写状态。
#
# 为什么单独一个容器：重建镜像必须摸到 docker.sock，而 docker.sock 等价于宿主机 root。
# 让它只待在这个一次性的执行器里，Web 容器碰不到 docker，被攻破最多也只能触发一次升级。
set -u

REPO_DIR="${REPO_DIR:-/vol2/1000/Docker/img}"
PROJECT="${COMPOSE_PROJECT:-img}"
SERVICE="${COMPOSE_SERVICE:-wallpaper}"
SLUG="${REPO_SLUG:-recipeck-commits/bing-daily-wallpaper}"

DATA="$REPO_DIR/data/upgrade"
LOG="$DATA/upgrade.log"
STATUS="$DATA/status.json"
REQUEST="$DATA/request.json"
HEARTBEAT="$DATA/heartbeat"
TOKEN_FILE="$DATA/git-token"

mkdir -p "$DATA"

# docker:cli 是 alpine，没装 tzdata，TZ=Asia/Shanghai 不生效（容器内是 UTC），
# 所以时间统一用 UTC 秒数 +8 小时算，格式固定带 +08:00。
cst() { date -u -d "@$(( $(date +%s) + 28800 ))" "$1"; }
now() { cst '+%Y-%m-%dT%H:%M:%S+08:00'; }

log() { printf '%s  %s\n' "$(cst '+%Y-%m-%d %H:%M:%S')" "$*" >>"$LOG"; }

# JSON 字符串里不能出现裸引号和反斜杠，统一剥掉并限长
esc() { printf '%s' "$1" | tr -d '"\\' | tr '\n\r\t' '   ' | cut -c1-800; }

# 写状态文件：state step message sha
status() {
  printf '{"state":"%s","step":"%s","message":"%s","sha":"%s","at":"%s"}\n' \
    "$(esc "$1")" "$(esc "$2")" "$(esc "$3")" "$(esc "${4:-}")" "$(now)" >"$STATUS.tmp" \
    && mv "$STATUS.tmp" "$STATUS"
}

finish() { # state step message sha
  status "$@"
  log "[$1] $3"
  rm -f "$DATA/running.json"
}

tail40() { tail -n 40 "$LOG" | tr -d '"\\' | tr '\n' ' ' | cut -c1-800; }

run_upgrade() {
  local sha bt remote
  cd "$REPO_DIR" || { finish failed "dir" "仓库目录不存在：$REPO_DIR"; return; }

  log "==== 开始升级（项目 $PROJECT / 服务 $SERVICE）===="
  status running "fetch" "正在从 GitHub 拉取 main…"

  if [ -f "$TOKEN_FILE" ]; then
    remote="https://x-access-token:$(tr -d '\r\n' <"$TOKEN_FILE")@github.com/${SLUG}.git"
  else
    remote="origin"
  fi

  ok=0
  i=0
  while [ "$i" -lt 4 ]; do
    i=$((i + 1))
    if git -c safe.directory='*' -c http.version=HTTP/1.1 fetch --prune "$remote" main >>"$LOG" 2>&1; then
      ok=1
      break
    fi
    log "fetch 第 $i 次失败，5 秒后重试"
    status running "fetch" "GitHub 连接失败，第 $i 次重试中…"
    sleep 5
  done
  if [ "$ok" != "1" ]; then
    finish failed "fetch" "git fetch 连续 4 次失败：$(tail40)"
    return
  fi
  if ! git -c safe.directory='*' reset --hard FETCH_HEAD >>"$LOG" 2>&1; then
    finish failed "reset" "git reset 失败：$(tail40)"
    return
  fi

  sha=$(git -c safe.directory='*' rev-parse --short=7 HEAD)
  bt=$(now)
  log "新版本 $sha（$bt）"

  # 本脚本以 root 跑（要访问 docker.sock），reset 出来的文件会变成 root 所有；
  # 把仓库文件和 .git 的属主改回目录属主，用户以后还能在服务器上直接用 git。
  uid=$(stat -c %u "$REPO_DIR" 2>/dev/null || echo "")
  gid=$(stat -c %g "$REPO_DIR" 2>/dev/null || echo "")
  if [ -n "$uid" ] && [ "$uid" != "0" ]; then
    git -c safe.directory='*' ls-files -z 2>/dev/null | xargs -0 chown "$uid:$gid" 2>/dev/null || true
    git -c safe.directory='*' ls-files 2>/dev/null | cut -d/ -f1 | sort -u | while read -r p; do
      [ "$p" = "data" ] || chown "$uid:$gid" "$p" 2>/dev/null || true
    done
    chown -R "$uid:$gid" .git 2>/dev/null || true
  fi

  status building "build" "新版本 $sha，正在构建镜像（约 2–4 分钟）" "$sha"
  if ! GIT_SHA="$sha" BUILD_TIME="$bt" docker compose -p "$PROJECT" -f "$REPO_DIR/docker-compose.yml" \
      up -d --build "$SERVICE" >>"$LOG" 2>&1; then
    finish failed "build" "构建或启动失败：$(tail40)" "$sha"
    return
  fi

  printf '%s %s\n' "$sha" "$bt" >"$DATA/last-ok"
  finish done "ok" "已升级到 $sha，容器已重建" "$sha"
}

log "upgrader 启动：仓库 $REPO_DIR / 项目 $PROJECT / 服务 $SERVICE"
status idle "idle" "空闲，等待后台点击升级"

# 本脚本自己也可能被升级（git reset 会覆盖它）。记下启动时的指纹，
# 一旦发现磁盘上的脚本变了就 exec 重启自己，换上新逻辑。
SELF="$0"
SELF_SUM=$(md5sum "$SELF" 2>/dev/null | cut -d' ' -f1)

while true; do
  touch "$HEARTBEAT"
  cur=$(md5sum "$SELF" 2>/dev/null | cut -d' ' -f1)
  if [ -n "$cur" ] && [ "$cur" != "$SELF_SUM" ]; then
    log "执行器脚本已更新，重启自己"
    exec sh "$SELF"
  fi
  if [ -f "$REQUEST" ]; then
    mv "$REQUEST" "$DATA/running.json" 2>/dev/null && {
      : >"$LOG"
      log "收到升级请求：$(tr -d '\n' <"$DATA/running.json")"
      run_upgrade
    }
  fi
  sleep 2
done
