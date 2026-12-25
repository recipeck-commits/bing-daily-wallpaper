import type { Metadata } from "next";
import { headers } from "next/headers";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "开放接口" };

const ENDPOINTS = [
  {
    method: "GET",
    path: "/today.webp",
    desc: "今日壁纸直链（图片，可直接当 src）",
    params: "w=480|1280|1920|uhd，date=YYYY-MM-DD",
    image: true,
  },
  {
    method: "GET",
    path: "/today-4k.jpg",
    desc: "今日原图直链（最大尺寸）",
    params: "date=YYYY-MM-DD",
    image: true,
  },
  { method: "GET", path: "/api/wallpapers", desc: "壁纸列表", params: "page, limit(≤96), tag, year, q, featured=1" },
  { method: "GET", path: "/api/wallpapers/today", desc: "今天这一张（JSON）", params: "—" },
  { method: "GET", path: "/api/wallpapers/{date}", desc: "按日期取详情", params: "date=YYYY-MM-DD" },
  { method: "GET", path: "/api/calendar", desc: "某月日历数据", params: "year, month" },
  { method: "GET", path: "/api/tags", desc: "标签与数量", params: "—" },
  { method: "GET", path: "/api/download/{id}", desc: "下载文件（计数）", params: "size=uhd|1920|1280|480" },
];

/** 当前访问地址：优先代理头，其次 Host；内网/本机一律 http */
async function baseUrl() {
  const h = await headers();
  const host = (h.get("x-forwarded-host") || h.get("host") || "localhost:3000").split(",")[0].trim();
  const protoHdr = (h.get("x-forwarded-proto") || "").split(",")[0].trim();
  const isLocal = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host) || /^192\.168\.|^10\.|^172\.(1[6-9]|2\d|3[01])\./.test(host);
  const proto = protoHdr || (isLocal ? "http" : "https");
  return `${proto}://${host}`;
}

export default async function DevelopersPage() {
  const s = getSettings();
  const base = await baseUrl();
  return (
    <div className="wrap">
      <div className="pagehead">
        <span className="pagehead__kicker mono">API</span>
        <h1 className="pagehead__title">开放接口</h1>
        <p className="pagehead__lede">
          只读接口默认开放，可直接给桌面客户端、电视盒子或自己的脚本用。
          {s.public_api === "0" ? "当前站点已关闭公开访问，需要带 X-API-Key。" : ""}
        </p>
      </div>

      <div className="apitable">
        {ENDPOINTS.map((e) => (
          <div key={e.path} className="apirow">
            <span className="apirow__method mono">{e.method}</span>
            <code className="apirow__path">{e.path}</code>
            <span className="apirow__desc">{e.desc}</span>
            <span className="apirow__params mono">{e.params}</span>
          </div>
        ))}
      </div>

      <div className="prose" style={{ marginTop: 40 }}>
        <h2>直接当图片用</h2>
        <p style={{ color: "var(--dim)" }}>
          下面两条不是 JSON，返回的就是图片本身，可以直接填进任何要图片地址的地方（壁纸 App、电视盒子、
          <code>img</code> 标签、快捷指令、桌面小组件）。
        </p>
        <pre className="codeblock">{`${base}/today.webp             # 今日壁纸（1920 WebP，默认）
${base}/today.webp?w=uhd       # 今日原图
${base}/today.webp?w=1280      # 只要 1280 宽
${base}/today.webp?date=2026-12-20   # 指定某天
${base}/today-4k.jpg           # 今日原图（最大尺寸，jpg 原图）`}</pre>
        <pre className="codeblock">{`<img src="${base}/today.webp" alt="今天的必应壁纸">

# 每天自动跟着变的 curl（保存成当天原图）
curl -L "${base}/today.webp?w=uhd" -o today.jpg

# 今天这一张的元信息（标题 / 地点 / 调色板）
curl "${base}/api/wallpapers/today"`}</pre>
        <p style={{ color: "var(--dim)", fontSize: 12.5 }}>
          响应头带 <code>X-Wallpaper-Date</code> 与 <code>X-Wallpaper-Size</code>，方便脚本判断拿到的是哪一天、哪一档；
          该接口不计下载次数，可直接公开引用。
        </p>

        <h2>返回结构</h2>
        <pre className="codeblock">{`{
  "items": [
    {
      "date": "2026-12-24",
      "titleZh": "冬日里的驯鹿",
      "location": "拉普兰大区",
      "country": "芬兰",
      "width": 3840, "height": 2160,
      "dominant": "#c7d8ea",
      "palette": ["#c7d8ea", "#8fa3b8", "..."],
      "tags": [{ "name": "芬兰", "slug": "fen-lan" }],
      "urls": {
        "1920": "/media/images/2026/12/2026-12-24-zh-CN-1920.webp",
        "uhd": "/api/download/wp_xxx?size=uhd"
      }
    }
  ],
  "total": 320, "page": 1, "limit": 24
}`}</pre>

        <h2>示例</h2>
        <pre className="codeblock">{`# 今天这一张
curl "${base}/api/wallpapers/today"

# 2026 年的芬兰
curl "${base}/api/wallpapers?tag=fen-lan&year=2026"`}</pre>
        <p style={{ color: "var(--dim)", fontSize: 12.5 }}>
          上面的地址按你当前访问的网址生成（现在是 <code>{base}</code>）；换域名或端口访问，示例会跟着变。
          如需密钥：在后台「API 密钥」生成，请求头带 <code>X-API-Key: bk_xxx</code>。
        </p>
      </div>
      <div style={{ height: "clamp(40px,6vw,80px)" }} />
    </div>
  );
}
