# 必应每日壁纸站 · 生产镜像
# 单阶段构建：Node 22（node:sqlite 需要 22.5+，sharp 用官方预编译二进制）
FROM node:22-bookworm-slim

# 版本信息由构建方注入（git pull 之后由 upgrader 脚本传 build-arg），
# 后台「版本与升级」页读这两个环境变量和 GitHub 最新提交比对。
ARG GIT_SHA=unknown
ARG BUILD_TIME=unknown

ENV NEXT_TELEMETRY_DISABLED=1 \
    NPM_CONFIG_REGISTRY=https://registry.npmmirror.com \
    TZ=Asia/Shanghai \
    APP_GIT_SHA=$GIT_SHA \
    APP_BUILD_TIME=$BUILD_TIME

# 时区 + 证书（同步必应图片要访问 https）
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates tzdata \
 && ln -sf /usr/share/zoneinfo/Asia/Shanghai /etc/localtime \
 && echo "Asia/Shanghai" > /etc/timezone \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# 先只拷依赖清单，利用层缓存
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

# 再拷源码构建
COPY . .
RUN npm run build

ENV NODE_ENV=production \
    WALLPAPER_DATA_DIR=/app/data \
    PORT=3000 \
    HOSTNAME=0.0.0.0

EXPOSE 3000

# 数据目录挂载到宿主机 ./data
CMD ["npx", "next", "start", "-H", "0.0.0.0", "-p", "3000"]
