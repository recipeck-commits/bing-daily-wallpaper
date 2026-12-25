/**
 * 图片与必应归档的共享逻辑：同步脚本与后台上传都走这里。
 */
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

export const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";

export const SIZES = [
  { key: "1920", width: 1920, quality: 84 },
  { key: "1280", width: 1280, quality: 82 },
  { key: "480", width: 480, quality: 78 },
];

export async function fetchJson(url, retries = 3) {
  let lastErr;
  for (let i = 0; i < retries; i++) {
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": UA, "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8" },
        signal: AbortSignal.timeout(25000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (e) {
      lastErr = e;
      await new Promise((r) => setTimeout(r, 800 * (i + 1)));
    }
  }
  throw lastErr;
}

export async function fetchBuffer(url, retries = 3) {
  let lastErr;
  for (let i = 0; i < retries; i++) {
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": UA, Referer: "https://www.bing.com/" },
        signal: AbortSignal.timeout(60000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return Buffer.from(await res.arrayBuffer());
    } catch (e) {
      lastErr = e;
      await new Promise((r) => setTimeout(r, 1000 * (i + 1)));
    }
  }
  throw lastErr;
}

export async function listArchive(mkt, days) {
  const out = [];
  // 必应官方归档：idx 只认 0~7，n 最多 8，两页合起来最多 15 天，再往前取到的是重复内容
  const want = Math.max(1, Math.min(15, Number(days) || 8));
  const pages = Math.max(1, Math.ceil(want / 8));
  const seen = new Set();
  for (let p = 0; p < pages; p++) {
    const idx = Math.min(7, p * 8);
    const url = `https://www.bing.com/HPImageArchive.aspx?format=js&idx=${idx}&n=8&mkt=${mkt}`;
    const json = await fetchJson(url);
    const imgs = Array.isArray(json?.images) ? json.images : [];
    if (!imgs.length) break;
    for (const img of imgs) {
      const key = `${img.startdate}|${img.urlbase}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(img);
    }
    if (p < pages - 1) await new Promise((r) => setTimeout(r, 400));
  }
  return out.slice(0, want);
}

/* ---------------- 历史归档（必应官方只给 15 天，更早的走第三方归档） ---------------- */

const ARCHIVE_API = "https://api.bimg.cc/all";

/** 2026-12-25 / 20261225 / 2026-12-25T00:00:00 → 2026-12-25 */
export function normalizeDate(raw) {
  const s = String(raw || "").trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  return null;
}

/**
 * 日期加减天数（YYYY-MM-DD），按 UTC 计算避免时区漂移。
 */
export function shiftDate(date, delta) {
  const m = String(date || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return date;
  const t = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) + delta * 86400000;
  return new Date(t).toISOString().slice(0, 10);
}

/** 1920x1080 直链换成同名的 UHD 原图 */
export function uhdOf(url) {
  return String(url || "").replace(/_1920x1080\.(jpg|jpeg|webp)$/i, "_UHD.jpg");
}

function toArchiveImage(row, date) {
  const url = String(row?.url || "");
  const srcs = [];
  if (url) {
    srcs.push(uhdOf(url));
    srcs.push(url);
  }
  const ub = url.match(/(\/th\?id=[^&]+)/);
  return {
    date,
    startdate: date.replace(/-/g, ""),
    copyright: String(row?.copyright || ""),
    copyrightlink: String(row?.copyrightlink || ""),
    title: String(row?.title || ""),
    urlbase: ub ? ub[1] : null,
    srcs,
  };
}

/**
 * 第三方归档单页读取。
 * 该接口挂在 Cloudflare 上，国内网络握手经常被卡住（实测约一半请求 10 秒连接超时），
 * 所以用「短超时快失败 + 逐步放长」的重试链兜住，而不是一次失败就放弃。
 */
const ARCHIVE_ATTEMPT_TIMEOUTS = [6000, 6000, 12000, 20000, 30000, 30000, 30000, 30000];

async function fetchArchivePage(page, mkt, limit = 20) {
  const url = `${ARCHIVE_API}?page=${page}&order=desc&limit=${limit}&mkt=${encodeURIComponent(mkt)}`;
  let lastErr = null;
  for (let i = 0; i < ARCHIVE_ATTEMPT_TIMEOUTS.length; i++) {
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": UA, Accept: "application/json", "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8" },
        signal: AbortSignal.timeout(ARCHIVE_ATTEMPT_TIMEOUTS[i]),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      let json;
      try {
        json = JSON.parse(text);
      } catch {
        throw new Error(`返回的不是 JSON（${text.slice(0, 40)}）`);
      }
      if (json?.code && json.code !== 200) throw new Error(`接口返回 ${json.code} ${json.msg || ""}`);
      return Array.isArray(json?.data) ? json.data : [];
    } catch (e) {
      lastErr = e;
      if (i < ARCHIVE_ATTEMPT_TIMEOUTS.length - 1) await new Promise((r) => setTimeout(r, 400 + 300 * i));
    }
  }
  throw new Error(`第 ${page} 页连试 ${ARCHIVE_ATTEMPT_TIMEOUTS.length} 次失败：${lastErr?.message || lastErr}`);
}

/**
 * 按日期区间从第三方归档（api.bimg.cc，覆盖必应历年的每日一图）取图。
 * 从最新往历史逐页翻，翻到比 from 更早的就停；每批并发 3 页。
 */
export async function listArchiveRange(mkt, from, to) {
  const out = [];
  const seen = new Set();
  const maxPages = 400;
  const batchSize = 3;

  for (let start = 1; start <= maxPages; start += batchSize) {
    const pages = [];
    for (let p = start; p < start + batchSize && p <= maxPages; p++) pages.push(p);
    const rowsPerPage = await Promise.all(pages.map((p) => fetchArchivePage(p, mkt)));

    let oldest = "";
    let empty = 0;
    for (const rows of rowsPerPage) {
      if (!rows.length) {
        empty++;
        continue;
      }
      for (const r of rows) {
        const raw = normalizeDate(r?.datetime);
        if (!raw) continue;
        // 该归档按「必应的 enddate」标注（比官方 startdate 晚一天，实测 2026-12-17 的图它记成 12-18），
        // 本站一律用 startdate 作为日期键，这里统一减一天对齐。
        const d = shiftDate(raw, -1);
        if (!oldest || d < oldest) oldest = d;
        if (from && d < from) continue;
        if (to && d > to) continue;
        if (seen.has(d)) continue;
        seen.add(d);
        out.push(toArchiveImage(r, d));
      }
    }

    if (empty === rowsPerPage.length) break; // 翻过头，没有更多数据
    if (from && oldest && oldest < from) break;
    await new Promise((r) => setTimeout(r, 200));
  }

  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

/** "冬日里的驯鹿，拉普兰大区，芬兰 (© Oliver Borchert/Shutterstock)" */
export function parseCopyright(raw, mkt) {
  const text = String(raw || "").trim();
  let body = text;
  let rights = "";
  const paren = text.match(/\s*[（(]\s*©?\s*([\s\S]*?)[)）]\s*$/);
  if (paren) {
    body = text.slice(0, paren.index).trim();
    rights = paren[1].trim();
  }
  const parts = body
    .split(/[，,]/)
    .map((s) => s.trim())
    .filter(Boolean);

  const title = parts[0] || "";
  let country = null;
  let location = null;
  if (parts.length >= 3) {
    country = parts[parts.length - 1];
    location = parts.slice(1, -1).join("，");
  } else if (parts.length === 2) {
    country = parts[1];
    location = parts[1];
  }
  if (location && country && location === country) location = null;

  const isZh = /^zh/i.test(mkt || "");
  return {
    title: isZh ? "" : title,
    titleZh: isZh ? title : null,
    location,
    country,
    copyright: text,
    rights,
  };
}

export function dateFromStart(startdate) {
  const s = String(startdate || "");
  if (!/^\d{8}$/.test(s)) return null;
  return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
}

export function quantizePalette(buf, colors = 5) {
  const buckets = new Map();
  for (let i = 0; i < buf.length; i += 3) {
    const r = buf[i];
    const g = buf[i + 1];
    const b = buf[i + 2];
    const key = `${r >> 5}-${g >> 5}-${b >> 5}`;
    const e = buckets.get(key) || { n: 0, r: 0, g: 0, b: 0 };
    e.n++;
    e.r += r;
    e.g += g;
    e.b += b;
    buckets.set(key, e);
  }
  const sorted = [...buckets.values()].sort((a, b) => b.n - a.n);
  const hex = (n) => n.toString(16).padStart(2, "0");
  return sorted.slice(0, colors).map((e) => {
    const r = Math.round(e.r / e.n);
    const g = Math.round(e.g / e.n);
    const b = Math.round(e.b / e.n);
    return `#${hex(r)}${hex(g)}${hex(b)}`;
  });
}

/**
 * 生成多档 WebP + LQIP + 调色板，按需保留原图。
 * @returns {{files:Record<string,string>, lqip:string, palette:string[], dominant:string|null, width:number, height:number, fileOrig:string|null, bytes:number}}
 */
export async function processImage({
  buffer,
  date,
  mkt,
  dataDir,
  retention = "all",
  baseName = null,
  origFormat = "jpeg",
}) {
  const imgDir = path.join(dataDir, "images");
  const origDir = path.join(dataDir, "originals");
  const [y, m] = date.split("-");
  const dir = path.join(imgDir, y, m);
  fs.mkdirSync(dir, { recursive: true });
  // 文件名只用安全字符，避免 mkt / date 里混入 ../ 之类把文件写到 data 目录之外
  const rawBase = baseName || `${date}-${mkt}`;
  const base = String(rawBase).replace(/[^\w.-]/g, "_").replace(/\.{2,}/g, "_");

  const meta = await sharp(buffer).metadata();
  const width = meta.width || 0;
  const height = meta.height || 0;

  const files = {};
  for (const s of SIZES) {
    const rel = path.posix.join("images", y, m, `${base}-${s.key}.webp`);
    await sharp(buffer)
      .rotate()
      .resize({ width: Math.min(s.width, width || s.width), withoutEnlargement: true })
      .webp({ quality: s.quality, effort: 4 })
      .toFile(path.join(dataDir, rel));
    files[s.key] = rel;
  }

  const lqipBuf = await sharp(buffer).resize({ width: 24 }).blur(1.2).webp({ quality: 42 }).toBuffer();
  const lqip = `data:image/webp;base64,${lqipBuf.toString("base64")}`;

  const raw = await sharp(buffer).resize(24, 24, { fit: "cover" }).removeAlpha().raw().toBuffer();
  const palette = quantizePalette(raw);
  const dominant = palette[0] || null;

  let fileOrig = null;
  if (retention !== "no-orig") {
    fs.mkdirSync(path.join(origDir, y), { recursive: true });
    const ext = origFormat === "png" ? "png" : "jpg";
    const rel = path.posix.join("originals", y, `${base}.${ext}`);
    const out = path.join(dataDir, rel);
    if (ext === "png") await sharp(buffer).png({ compressionLevel: 9 }).toFile(out);
    else await sharp(buffer).jpeg({ quality: 92, mozjpeg: true }).toFile(out);
    fileOrig = rel;
  }

  return {
    files,
    lqip,
    palette,
    dominant,
    width,
    height,
    fileOrig,
    bytes: buffer.length,
  };
}
