# 今日之图 · 必应每日壁纸

一个自建的必应每日壁纸归档站：前台是画廊（今日大图、归档、日历、标签、详情、开放接口），后台是一套完整 CMS（登录、壁纸管理、同步、标签、用户、日志、API 密钥、统计、设置、备份）。

技术上刻意做到**零外部服务依赖**：Next.js 15 全栈 + 本地 SQLite（`node:sqlite`）+ 本地文件存图，不需要 Docker、不需要数据库服务器、不需要 Redis。

---

## 一、怎么跑起来

双击 `start.bat` 即可。它会依次做三件事：装依赖 → 构建 → 启动。

- 前台：http://localhost:3000
- 后台：http://localhost:3000/admin
- 局域网内其它设备：http://<这台机器的局域网IP>:3000（首次访问被拦，去 Windows 防火墙放行 Node.js 即可）

首次启动会比较慢（依赖安装 + 构建），之后再启动是秒开。

手动跑也可以：

```bat
npm ci
npm run build
npm run start
```

开发模式（改代码热更新）：`npm run dev`

## 二、后台账号

| 项目 | 值 |
| --- | --- |
| 地址 | `/admin` |
| 邮箱 | `admin@local` |
| 密码 | 不入库、不写文档：首次初始化时由 `node scripts/seed.mjs` 随机生成并打印在控制台 |
| 角色 | OWNER（站长） |

忘记密码就在服务器上执行 `node scripts/seed.mjs --reset admin@local`，会生成新的随机密码并打印。

角色分三级：`EDITOR`（只能编辑壁纸与标签）< `ADMIN`（可同步、看日志、管密钥）< `OWNER`（可管用户、改站点设置、备份）。

## 三、数据在哪

所有用户数据只在一个目录：**`data\`**

```
data\
├─ app.db                 SQLite 数据库（WAL 模式）
├─ .session-secret        登录 cookie 的签名密钥（删了等于所有人重新登录）
├─ images\YYYY\MM\        每张壁纸的 1920 / 1280 / 480 三档 WebP
├─ originals\YYYY\MM\     可选保留的 4K 原图
└─ backups\               后台点「立即备份」生成的 .db 快照
```

想换数据目录，改 `start.bat` 里的 `WALLPAPER_DATA_DIR`（或 `.env.local` 同名变量）即可。**注意变量值不要带行尾空格**，程序里已做清洗，但换路径时仍建议写成 `set "WALLPAPER_DATA_DIR=D:\walls\data"`。

备份 = 复制整个 `data\` 目录；只复制 `app.db` 不含图片。后台「站点设置 → 备份」用 `VACUUM INTO` 生成一致性快照，不会影响正在运行的站点。

## 四、壁纸怎么进来

三种方式，都在后台完成：

1. **自动同步**（推荐）：后台「同步中心」把开关打开、设一个时间点（默认每天 14 点），服务进程内每 10 分钟检查一次，到点自动抓取必应当天与最近几天的壁纸。同步记录会留在「同步中心」表格里，可以看到每天新增/跳过多少。
2. **手动同步**：同步中心点「立即同步」（默认补最近 8 天），或命令行 `npm run sync -- --days 30`。
3. **手动上传**：后台「上传新图」，支持 JPG/PNG/WebP，会自动生成三档 WebP、24px 占位图、5 色调色板和拍摄地/标签，上传后即是草稿或直接发布。

同步管线会顺带做这些事：三档 WebP（1920/1280/480）、LQIP 占位图、主色 + 5 色调色板（前台按图取强调色的来源）、按拍摄地自动生成标签、原图按需保留。

## 五、前台有哪些页面

| 路径 | 说明 |
| --- | --- |
| `/` | 今日一张 + 七天胶片带 + 精选网格 |
| `/archive` | 全部归档，支持年份、标签、关键词筛选 |
| `/calendar` | 日历视图，有图的日子高亮 |
| `/tags`、`/tags/<slug>` | 按拍摄地/主题找图（支持中文标签） |
| `/w/<日期>` | 单张详情：分辨率、原图体积、调色板、四档下载、上下张、相关推荐；该日没有壁纸时改成一整页「日期本身」 |
| `/developers` | 开放接口说明（JSON API 的用法与密钥） |
| `/api/*` | 公开 JSON 接口：列表、今日、按日期、日历、标签、下载、浏览计数 |

## 六、开放接口

默认公开（可在后台「站点设置」关掉，关掉后必须带 API 密钥）：

```bash
curl http://localhost:3000/api/wallpapers?limit=10
curl http://localhost:3000/api/wallpapers/today
curl http://localhost:3000/api/wallpapers/2026-12-24
curl http://localhost:3000/api/tags
curl http://localhost:3000/api/calendar?month=2026-12
```

密钥在后台「API 密钥」页生成（`bwk_` 开头），请求时带 `?key=` 或 `Authorization: Bearer <key>`。密钥一旦停用立即失效。

### 直接当图片用的直链

不是 JSON，返回的就是图片本身，可直接填进 `<img src>`、电视盒子、壁纸 App、快捷指令：

```bash
/today.webp                     # 今日壁纸 1920 WebP（默认）
/today.webp?w=1280              # 480 / 1280 / 1920 / uhd
/today.webp?w=uhd               # 今日原图尺寸的 WebP（首次转码后缓存）
/today.webp?date=2026-12-20     # 指定某天
/today-4k.webp                  # 4K WebP 直链（同 ?w=uhd，首次访问转码，缓存在 data/images/uhd/）
/today-4k.jpg                   # 今日原图 jpg 别名（不发 WebP，扩展名与编码一致）
```

- 响应头带 `X-Wallpaper-Date`、`X-Wallpaper-Size`、`ETag`，并带 `Access-Control-Allow-Origin: *`，方便脚本判断与跨域引用。
- 所有直链都带 `X-Content-Type-Options: nosniff`，且返回的编码与扩展名一致（`.webp` 一定是 WebP，`.jpg` 一定是 JPEG）。
- 该接口**不计下载次数**；参数非法返回 400，没有该日期返回 404。
- `/developers` 页面上的示例地址由**当前访问的域名+端口**动态生成（读 `Host` / `X-Forwarded-*`），换域名或反代后自动跟着变，不再写死 IP。

## 七、目录结构

```
app/                      源码
├─ db/schema.sql          表结构（唯一来源，首次连接时幂等建表）
├─ scripts/
│  ├─ sync.mjs            同步必应壁纸（可 --days N / --quiet）
│  ├─ seed.mjs            建/重置管理员账号
│  └─ lib/imaging.mjs     图片处理管线（三档 WebP + LQIP + 调色板）
├─ src/app/(site)/        前台页面
├─ src/app/admin/         后台页面 + 所有 server actions
├─ src/app/api/           JSON 接口与媒体/下载出口
├─ src/lib/               db / queries / auth / settings / media 等
├─ src/components/        前台组件
├─ src/instrumentation.ts 每日自动同步调度
└─ start.bat              一键启动
```

## 八、已知边界

- 单用户自用定位：没有注册入口，账号只能在后台或命令行创建。
- 图片存本地磁盘：数据目录多大，站点就能存多少张（40 天 4K 原图约 150MB，只留 WebP 约 3MB/天）。
- 自动同步依赖这台机器开着；关机期间错过的日子，用「补抓历史」或 `npm run sync -- --from 2026-11-01 --to 2026-11-30` 补。
- **必应官方归档只留最近 15 天**（`idx` 只认 0–7、`n` 最多 8），再往前翻拿到的是重复数据。更早的日期由「补抓历史」改走第三方归档 `api.bimg.cc`（覆盖必应历年每日一图，按页向前翻），拿到 1920 直链后换 `_UHD.jpg` 取 4K 原图入库。该接口在 Cloudflare 上，国内网络握手间歇性超时，脚本用 8 次递进超时重试兜住，并按 3 页/3 张并发下载，所以偶尔会慢但不会漏。
- 站点默认只监听局域网；要公网访问需要自己做反向代理 + HTTPS，并把 `data\.session-secret` 保管好。

---

## 十一、部署在 NAS 上（Docker，已上线）

当前正式实例跑在这台飞牛 NAS 上，**不在 Windows 电脑上**：

| 项目 | 值 |
| --- | --- |
| 访问地址 | http://192.168.1.115:18090 |
| 后台 | http://192.168.1.115:18090/admin |
| 容器 / 镜像 | `bing-wallpaper` / `bing-wallpaper:1.0.0`（Node 22，`TZ=Asia/Shanghai`） |
| 宿主机目录 | `/vol2/1000/Docker/img`（= 资源管理器里的 `Z:\img`） |
| 数据挂载 | `./data` → 容器 `/app/data` |
| 重启策略 | `restart: always`，NAS 重启自动拉起 |

常用运维命令（SSH 到 NAS，`feiniu@192.168.1.115`）：

```bash
sudo docker logs -f bing-wallpaper        # 看日志（同步任务也会打在这里）
sudo docker restart bing-wallpaper        # 重启
cd /vol2/1000/Docker/img
sudo docker compose build && sudo docker compose up -d   # 改了代码后重新构建上线
sudo docker compose down                  # 停止
```

**改了代码怎么更新**：Windows 上双击 `Z:\img\deploy-nas.bat`（只问一次 NAS 密码），它会重新 `build` + `up -d`，数据不动。

自动同步在容器里跑：每天 07:00 触发（设置里可改），错过的日子在「同步中心 → 补抓历史」补。

---

## 十二、首页天气 / 权限标记 / 网站背景

**首页天气**（后台「站点设置 → 首页天气」可开关、可改默认城市）

- 数据源：中国气象局 `weather.cma.cn`（免 key、国内直连），`/api/weather` 代理并缓存 10 分钟。open-meteo 在国内容器里直接超时，已弃用。
- 站点解析：拉 `/api/map/weather/1` 的全国 2400+ 站点坐标，按访客经纬度算最近站点（缓存 30 分钟）；直辖市优先用城市站（北京而不是朝阳）。
- 定位顺序：浏览器 `navigator.geolocation`（仅 HTTPS/localhost）→ 公网 IP 粗定位 → 后台默认城市。
- **内网 http 访问时跳过 IP 定位**：用 `192.168./10./172.16-31` 打开站点时直接用后台默认城市，避免运营商出口/代理把城市识别错。
- 展示：桌面左上角「城市 温度 天气」，悬停看体感/高低温/湿度/风向风力；手机端只留温度。

**后台权限标记**

- 唯一来源 `src/lib/adminPages.ts` 的 `ADMIN_PAGES`：每个界面标 `min` 角色（EDITOR < ADMIN < OWNER）。
- 侧栏每一项都带角色徽标，权限不够的项变暗，点进去是「这个界面需要 X 权限」页；页面标题右侧显示「所需角色 + 当前角色」。
- 服务端硬拦截：`同步中心 / 操作日志 / API 密钥` 需 ADMIN，`用户与角色 / 站点设置` 需 OWNER；未登录一律跳登录页。

**网站背景**

- 全站固定层（`position: fixed; z-index: -1`），默认取「今日一张」，可改为 指定某天 / 纯色 / 关闭。
- 可调模糊 0–60px、压暗 0–95、滚动时是否固定。位置：后台「站点设置 → 网站背景」。

## 十三、关于页可编辑

后台「内容 → 关于页」（`/admin/about`，EDITOR 及以上）可以改 页眉小标 / 大标题 / 导语 / 正文，保存后前台 `/about` 立即生效，不用重启。

- 正文用极简 Markdown 子集：`## 小标题`、`- 列表项`、空行分段、`**加粗**`；不支持 HTML（防注入）。
- 占位符会在渲染时换成实时数据：`{total}` 总数、`{tags}` 标签数、`{span}` 年份跨度、`{site_title}` 站点名、`{site_desc}` 站点描述。
- 内容存 `setting` 表的 `about_kicker / about_title / about_lede / about_body`，默认值在 `db/schema.sql`；导语留空则自动用站点描述。

## 十四、安全审计与加固（2026-12-25）

对线上实例做了一轮 bug / 后门 / 错误排查，结论与处置如下。

**已修复（严重）**：`/media/[...path]` 原本只做「路径不越出 data 目录」的检查，不限子目录与扩展名，导致 `data/` 下任何文件都能被直接下载——实测 `GET /media/.session-secret`（会话签名密钥）与 `GET /media/app.db`（含密码哈希、密钥哈希、全站数据）都返回 200，`data/backups/*.db` 同理。现在该路由只放行 `data/images/**`，且扩展名必须在 `webp/jpg/jpeg/png/avif` 白名单内，任何点段（`..`、隐藏文件）或非 `images/` 开头一律 403，并补了 `X-Content-Type-Options: nosniff`。修复后线上复测：`.session-secret / app.db / backups/ / initial-credentials.txt` 全部 403，真实图片仍 200。

**密钥轮换**：因为旧 `.session-secret` 曾被公网可读，已删除让系统重新生成（96 位 hex、`0600`）。轮换后所有后台会话失效，需要重新登录一次。

**其他修补**：

- 上传壁纸的 `mkt` 参数会进图片文件名，之前未校验，可借 `../` 把图片写到 data 目录之外；现在只接受 `xx-XX` 形式的市场码，`processImage` 内部再对文件名做一次白名单消毒。
- 登录限速原来只按邮箱计数，现在同时按 IP 计（同 IP 5 分钟内 30 次失败即锁），并定期清理过期计数，避免 Map 无限增长。
- 删除备份的文件名校验补齐（禁止 `..`、`.` 与路径分隔符）。
- `/api/view/[id]`、`/api/download/[id]` 加了「同 IP 同图 10 分钟只计一次」的进程内限速，挡脚本刷浏览量/下载量。
- 全局安全响应头：`X-Content-Type-Options`、`X-Frame-Options: SAMEORIGIN`、`Referrer-Policy`、`Permissions-Policy`（仅允许本站用定位）；`/admin/**` 额外 `no-store` + `noindex`。会话 Cookie 在 `X-Forwarded-Proto: https` 时自动加 `secure`，内网 http 下不加，避免收不到 Cookie。

**查过但没有问题的**：SQL 全部参数化（排序字段是白名单，不是拼接）；密码用 scrypt(N=16384,r=8,p=1) + `timingSafeEqual`；会话是 HMAC-SHA256 且每次请求回表校验 `active` 与 `token_version`（禁用账号、改密码即时失效）；`requireRole` 覆盖所有写操作；登录失败文案统一，不泄露账号是否存在；无 `eval` / `new Function` / `dangerouslySetInnerHTML` / `document.write`；两处 `spawn` 都是数组传参、不经 shell；关于页正文走自研 Markdown 子集，不支持 HTML，无 XSS 面；备份用 `VACUUM INTO`，参数化。

**仍是设计取舍（未改）**：

- 站点跑在内网 http，没有 HTTPS：Cookie 无法强制 `secure`，浏览器定位在部分浏览器需 `localhost`/HTTPS 才可用，首页天气因此在内网走「默认城市」而不是浏览器定位。要彻底解决需要在 NAS 前置一个反代 + 证书。
- 登录限速是进程内 Map，容器重启即清零；单实例够用，不做分布式。
- `data/initial-credentials.txt` 仍会由种子脚本生成（含初始密码明文），务必改完密码后删除该文件。

---

## 十五、没有壁纸的日子：大字日期 + 农历 / 节气 / 节假日（2026-12-25）

日历里「这一天没图」的格子，不再是小号数字占位，而是一块**日期牌**：大号日号 + 农历 + 节日/节气标记；点进去也不再 404，而是一整页「这一天本身」。

**算法全部本地算，不依赖任何在线接口，也不依赖 ICU**：

- 节气：VSOP87 截断级数求太阳视黄经（含光行差与简化章动），牛顿迭代反解 24 个节气时刻。对照香港天文台 2026 年表，24 项日期全对、时刻差 0–1 分钟。
- 农历：Meeus《天文算法》第 49 章定朔公式（25 项周期修正 + 行星修正）定每月初一，「冬至所在月为十一月」逐段编号，一回归年出现 13 个月时取第一个无中气的月为闰月。
  - 实测通过：春节 2024-02-10 / 2025-01-29 / 2026-02-17 / 2027-02-06；闰月 2023 闰二月、2025 闰六月、2028 闰五月、2031 闰三月；2027-02-05 判为「腊月廿九 · 除夕」，与国务院办公厅 2027 年放假安排一致。
  - 之所以不用 `Intl` 的 `chinese` 历：它对 2027 年春节和 2025 闰六月给出错误结果。
- 节日：公历（元旦、情人节、妇女节、植树节、劳动节、青年节、儿童节、教师节、国庆节、平安夜、圣诞节）+ 农历（春节、元宵、龙抬头、端午、七夕、中元、中秋、重阳、腊八、小年）+ 除夕（腊月最后一天，自动区分大小月）。干支纪年由农历年推出。

**界面**：

- 日历空格：日号用 `clamp(22px,2.7vw,40px)` 的大字，下面一行农历，再下面最多两个标记（节日优先、节气其次）；周日数字暖橙、周六冷蓝，与图片格的角标数字区分开。月份标题后面补本月节气，例如「大雪 7 日 · 冬至 22 日」。
- `/w/<日期>`：该日没有壁纸时不再 404，改为「BLANK — 这一天没有壁纸」整页，含超大日号、农历与公历、出家/节气/节日对照表、回到当月日历、前后各一张壁纸的入口；`<title>` 也会带上节日名。
- 窄屏（≤760px）：日历格只保留一个标记（节日优先），农历缩到 10.5px；整页形态的标记全部保留。

相关文件：`src/lib/cn-day.ts`（算法）、`src/components/DayPlate.tsx`（日期牌，`cell` / `page` 两种形态）、`src/app/(site)/calendar/page.tsx`、`src/app/(site)/w/[date]/page.tsx`、`src/app/globals.css`（`.dayplate*` / `.dayblank*`）、`src/lib/queries.ts` 的 `getNeighborsAny`。

---

## 十六、后台「服务器状态」与时间（2026-12-25）

后台概览页在四张统计卡下面加了一张「服务器状态」卡，用来一眼看出这台 NAS 上的容器是不是健康、忙不忙：

- **服务器时间**：大字时钟，秒级跳动。时间基准来自服务端渲染那一刻，客户端按经过时间往后推，所以显示的是服务器时间（容器是 `Asia/Shanghai`，UTC+8），不会跟着访客电脑时区跑；下面一行还会标出「与本机同一时区 / 比本机快 N 小时」。
- **进程已运行 / 主机已运行**：前者是 Node 进程的 `process.uptime()`（每次部署重启会归零），后者是 `os.uptime()`，即 NAS 本身的开机时长。
- **系统负载（N 核）**：`os.loadavg()` 的 1/5/15 分钟负载。
- **进程内存 / 宿主机内存**：Node 的 RSS 与堆占用；宿主机按 GB 显示已用/总量（容器里读到的就是 NAS 的真实内存）。
- **运行环境**：Node 版本 + `Linux x64`（悬停可看完整内核版本）。
- **数据库**：`data/app.db` 当前体积。
- **服务状态**：能渲染这张卡就说明服务在正常响应。

实现：`src/lib/serverinfo.ts`（取数 + 时长/GB 格式化）、`src/components/admin/ServerClock.tsx`（客户端时钟），卡片在 `src/app/admin/(panel)/page.tsx`，样式在 `src/app/admin/admin.css` 的 `.srv*`。宽屏 4 列、≤1100px 变两列、手机上时钟单独一行。整张卡跟着概览页一起，需要 EDITOR 及以上权限。

---

## 十七、历史补抓为什么以前无效、现在怎么补（2026-12-25）

**症状**：后台「同步中心 → 补抓历史」填 16 天、30 天，跑完新增永远是 0。

**根因**：旧实现只翻必应官方归档 `HPImageArchive.aspx` 的 `idx` 分页，而该接口 `idx` 只认 0–7、`n` 最多 8，**最多只能拿到 15 天**；`idx=8` 和 `idx=16` 返回的是同一批图。所以「往前抓第 16 天」永远为空——不是脚本没跑，是数据源根本没有更早的数据。旧界面还写着「必应归档最多约 30 天、可填 60」，属误导文案。

**现在的做法**：

- 日常同步（最近 N 天）仍走必应官方接口，`N` 上限收到 15，超过的部分不再假装能抓。
- 「补抓历史」改成选 **开始日期 / 结束日期**：
  - 服务端 `runSync` 不再传 `--days`，改传 `--from` / `--to`（`src/app/admin/actions.ts`，并校验日期格式、区间顺序）；
  - `scripts/sync.mjs` 走 `listArchiveRange()`，向第三方归档 `https://api.bimg.cc/all?page=N&order=desc&limit=20&mkt=xx` 逐页向历史翻，翻到早于 `from` 就停；
  - 归档只给 1920 直链，脚本把 `_1920x1080.jpg` 换成 `_UHD.jpg` 拿 4K 原图（实测 3.5–4MB 真 4K），再走原来的三档 WebP + LQIP + 调色板管线。
- **该接口在 Cloudflare 上，国内网络握手约一半会 10 秒连接超时**，所以 `fetchArchivePage()` 用 8 次递进超时（6s→6s→12s→20s→30s…）重试，页码按 3 页并发、图片按 3 张并发下载；实测 6 天约 40 秒，30 天约 3–4 分钟。
- 同步记录里多了一行补抓区间（`sync_job.range`，老库在启动时自动 `ALTER TABLE` 补列）。

**自测结论**：本地用临时数据目录跑 `--from 2026-11-28 --to 2026-11-30`，新增 3 天，`originals/` 落 3 张 3840×2160 原图，三档 WebP 齐全。

---

## 十八、日期口径：一张图算「哪一天」的（2026-12-26）

**症状**：12 月 26 日打开站点，「今天」是空的，最新一张却显示成 12 月 25 日。

**根因**：必应归档每条记录有 `startdate` 和 `enddate`。今天首页上挂着的那张图，是 `startdate=20261225 / enddate=20261226`——**它属于 26 日这天**。早期代码拿 `startdate` 当日期键，于是每张图都整体早记一天，最后一张永远差一天，「今天」这一格永远空着。

**现在的做法**：站点统一按 **`enddate`（这张图覆盖的那一天，也就是用户认知里的「今天」）** 入库：

- `scripts/sync.mjs` 的 `dateOf()` 优先用 `enddate`，缺失时退回 `startdate+1`；
- 第三方归档 `api.bimg.cc` 的 `datetime` 本身就是这个口径，**不再做 -1 天偏移**；
- 老库用一次性脚本 `scripts/migrate-enddate.mjs`（`--dry` 预演）把既有行整体 `+1 天`，磁盘上 `images/<年>/<月>/<日期>-<地区>-*.webp`、`originals/<年>/<日期>-<地区>.jpg` 一起改名，保留 id / 浏览量 / 标签；迁移完写入 `setting.date_key = enddate`，重复执行直接退出。

**结果**：2026-12-26 当天入库「峰区国家公园」那张（`DerbyshireSnow`），`/today.webp` 直接返回当天的图；库里 2026-11-25 ~ 12-26 连续无缺。迁移前的数据库备份在 `data/app.db.bak-before-enddate`。

## 十九、自动同步不按后台设置的时间跑（2026-12-26）

**症状**：后台把「每天几点执行」设成 `00:00`，结果一天里反复出现同步任务，而且时间点很散（`00:39`、`00:46`…每次改代码重新部署后又多出一条）。

**根因**：`src/instrumentation.ts` 判断「今天跑过没有」时，拿 `sync_job.started_at`（**UTC** ISO 串）直接和「东八区当天 `00:00`」拼出来的字符串比大小：

```ts
const done = all("SELECT ... WHERE started_at >= ?", `${today}T00:00:00`)[0]; // today 是 CST 日期
```

在 `00:00–08:00` 这段（= UTC 前一天 16:00–24:00）里，`started_at` 永远小于 `${today}T00:00:00`，于是判定「今天还没跑」，**每 10 分钟重跑一次**；容器每次重启 / 部署也各补跑一次。

**现在的做法**：

- 先把 `started_at` 换算成东八区日期（`Date.parse + 8h` 再取 `YYYY-MM-DD`）再和今天比，跨时区比较的坑消失；
- 今天已有 `DONE` 或 `RUNNING` 就跳过；只有 `FAILED` 才允许重试，且一天最多 3 次，避免失败时死循环刷屏；
- 检查间隔从 10 分钟改成 **60 秒**，所以设成 `HH:00` 实际会在 `HH:00–HH:01` 之间触发，误差 1 分钟内；
- 后台改时间即时生效（`getSettings()` 每次直读数据库，不缓存）。

**验证**：部署重启（01:03 CST）后 20 分钟内 `sync_job` 数量保持 22 不变——旧代码在这里必然多出一条任务。

**顺带**：用修好的补抓把 **2026-11-01 ~ 11-30 全部补齐**（新入库 24 张，11 月从「只有 25–30」变成整月 30 天连续），所以 11-17 这类之前点开是空格的日期现在都有图了。全库 56 张，四档文件（原图 / 1920 / 1280 / 480）经脚本核对**无缺失**。

**已知小瑕疵**：约 16 张图的地点字段为空（`location IS NULL`），因为必应版权串只有 1–2 段、分不出「地点 / 国家」，例如「玫瑰岛航拍图，巴哈马」。详情页会只显示国家或不显示地点，不影响图片本身。

## 二十、日历「17 号对不上、23 和 24 一样」的真相：图片长缓存（2026-12-26）

**症状**：日历按日期排好，但格子里的图整体错位——17 号显示 18 号的图、23 号和 24 号是同一张雪花球；刷新页面也不一定好。

**根因**：`/media` 路由返回 `Cache-Control: public, max-age=31536000, immutable`，URL 里只有文件名。而十八节的日期口径迁移把图片**按新日期改名重排**了（`2026-12-17-zh-CN-480.webp` 的内容从「韦内雷港」换成了「第一只见川桥梁」）。文件名没变、内容变了 + 一年 immutable 缓存 ⇒ 老访客的浏览器一直拿缓存里的旧图，于是每格都像"挪了一天"，最后一天和前一天的图还会撞在一起。服务端渲染本身是对的（逐格比对 `href` 与 `<img>` 文件名，0 错位）。

**修复**：图片 URL 统一带上记录自己的 `updated_at` 指纹。

- `src/lib/media.ts` 增加 `mediaVersion()`，`media(path, version)` 拼 `?v=<updated_at 数字>`；新增 `thumb()` / `bigSrc()` 两个语义化helper，`srcSet` / `fallbackSrc` 自动带版本；
- 所有 `media(fileX)` 调用点改为带 `updatedAt`（前台首页/日历/详情、后台概览/壁纸列表/壁纸详情/统计、登录页、站点背景）；
- `scripts/sync.mjs` 的 upsert 本来就写 `updated_at = excluded.updated_at`，所以以后同一天换图也会自动换 URL；
- 详情页首屏大图补 `fetchPriority="high"`，减少首帧黑屏。
- `topWallpapers()` 查询补 `updated_at` 字段（后台统计页缩略图用）。

**验证**：日历 HTML 里的缩略图已变成 `/media/images/2026/12/2026-12-17-zh-CN-480.webp?v=61225164309610` 这种形式；`/calendar` 重新渲染后 17 号=见川桥梁、23 号=穹顶餐厅、24 号=雪花球，不再错位。

**注意**：老 URL 的缓存已经在用户浏览器里，**需要强制刷新一次**（Ctrl+F5 / 手机上下拉或清站点数据）；刷新后因为没有 `?v=` 的老地址不会再被请求，问题不会复发。

## 二十一、远程升级：push 到 GitHub，后台点一下就上线（2026-12-26）

**目标**：本地改完 → `git push` 到 GitHub `main` → 后台「版本与升级」页看到「落后 N 个提交」→ 点『立即升级』→ 线上自动 `git pull` + 重建镜像，不用再开电脑跑部署脚本。

**架构（两个容器）**：

| 容器 | 职责 | 权限 |
| --- | --- | --- |
| `bing-wallpaper` | 前台 + 后台，只负责「写升级请求 / 读状态」 | 不碰 docker，只有 `./data` |
| `bing-upgrader` | 每 2 秒看一次 `data/upgrade/request.json`，有请求就 `git fetch main` → `git reset --hard` → `docker compose up -d --build wallpaper` | 唯一挂 `docker.sock` 的容器 |

> 为什么拆开：重建镜像必须访问 docker，而 `docker.sock` 等价于宿主机 root。把它关在一个只读脚本、不对外提供任何端口的 sidecar 里，Web 容器即使被攻破也最多只能触发一次升级，拿不到主机权限。

**触发协议**（都在 `data/upgrade/`，`data/` 不进仓库）：

- `request.json`：后台点按钮时原子写入（含 id / 时间 / 操作者 / 目标 SHA），sidecar 取走后改名为 `running.json`；
- `status.json`：`{state, step, message, sha, at}`，`state` 走 `idle → running → building → done/failed`，页面每 5 秒刷新读它；
- `upgrade.log`：本轮 git + docker build 的完整输出（页面显示最后 40 行）；
- `heartbeat`：sidecar 每 2 秒 touch 一次，超过 30 秒没动 ⇒ 页面顶部提示「执行器没有心跳」；
- `git-token`：可选，仓库改私有后才需要，页面写入，权限 600。

**版本号怎么来的**：`Dockerfile` 里 `ARG GIT_SHA / BUILD_TIME` → `ENV APP_GIT_SHA / APP_BUILD_TIME`，由升级脚本构建时 `GIT_SHA=$(git rev-parse --short=7 HEAD) docker compose up -d --build` 注入；后台读这两个环境变量（`src/lib/version.ts`）和 GitHub `commits?sha=main` 的结果比对，找到本机 SHA 在列表里的位置，前面那几条就是「可升级的提交」。

**部署前提**：服务器目录（`/vol2/1000/Docker/img`）必须是 **git 仓库**，`data/` 和 `.env.local` 被 `.gitignore` 忽略所以升级不会动数据。首次把这个目录变成仓库：

```bash
cd /vol2/1000/Docker/img
git init -b main
git remote add origin https://github.com/recipeck-commits/bing-daily-wallpaper.git
git fetch origin main && git reset --hard FETCH_HEAD
```

之后升级只需在后台点按钮。**注意**：`git reset --hard` 会覆盖服务器目录里任何本地改动（含以前 `robocopy` 同步上去的旧文件），所以以 GitHub 为唯一来源；`.env.local`、`data/`、`node_modules` 这些未跟踪的东西不受影响。

**安全边界**：升级接口 `requireRole("OWNER")` + Next server action 的同源校验；执行器只会跑写死的命令序列，`request.json` 里的字段只用于展示、不参与命令拼接；仓库名输入按 `[\w.\/-]` 白名单过滤，令牌只落 `data/upgrade/git-token`（600），不进数据库、不进仓库。

**已知代价**：重建镜像期间本站会中断 1–3 分钟（容器被 recreate），升级页在中断瞬间可能打不开，重连后状态和日志都在。

**改 `scripts/upgrader.sh` 本身**：它会发现自己的 md5 变了就 `exec` 重启自己，所以改完 push 再点升级，新逻辑随后自动生效；实在卡住就在服务器上 `docker compose -p img up -d upgrader` 手动重启这个容器。

**别再用的老流程**：`deploy-nas.ps1` / `deploy-nas.bat` 那套 `robocopy C:\bw\app Z:\img` 是 git 之前的同步方式。现在服务器目录是 git 仓库，`robocopy` 会把本地文件盖进去、把工作区弄脏，下一次后台升级又被 `git reset --hard` 无声改回去——容易误以为"改动没生效"。日常改动只走 `git push` + 后台点升级；只有在完全连不上 GitHub 时才临时用一次 `deploy-nas.ps1`。

**GitHub 限流**：匿名访问 API 每小时 60 次，检测结果在进程内缓存 3 分钟，升级期间的自刷新不会重复打。如果看到「GitHub 返回 403」，等几分钟，或者在升级页右下角填一个只读令牌（`ghp_…` / `github_pat_…`），额度变成 5000 次/小时，顺带也支持私有仓库。

---

壁纸版权归原作者所有，本项目仅做个人归档与非商业欣赏使用。数据来自 Bing 每日壁纸。
