import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import sharp from "sharp";
import { getToday, getWallpaperByDate } from "@/lib/queries";
import { DATA_DIR } from "@/lib/db";

/** w 参数 → 数据库字段（uhd 用原始大图） */
export function pickField(w: string | null): { field: string; given: string } | null {
  const k = (w || "1920").toLowerCase().trim();
  if (k === "uhd" || k === "4k" || k === "3840" || k === "original" || k === "orig")
    return { field: "fileOrig", given: "uhd" };
  if (k === "1920" || k === "1080" || k === "full") return { field: "file1920", given: "1920" };
  if (k === "1280" || k === "720" || k === "md") return { field: "file1280", given: "1280" };
  if (k === "480" || k === "sm" || k === "thumb") return { field: "file480", given: "480" };
  return null;
}

function typeOf(abs: string): string {
  const ext = path.extname(abs).toLowerCase();
  if (ext === ".webp") return "image/webp";
  if (ext === ".png") return "image/png";
  if (ext === ".avif") return "image/avif";
  return "image/jpeg";
}

function send(abs: string, type: string, wp: any, given: string, dateQ: string) {
  const stat = fs.statSync(abs);
  const stream = Readable.toWeb(fs.createReadStream(abs)) as unknown as ReadableStream;
  return new Response(stream, {
    headers: {
      "Content-Type": type,
      "Content-Length": String(stat.size),
      "Content-Disposition": "inline",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": dateQ
        ? "public, max-age=86400"
        : "public, max-age=300, stale-while-revalidate=600",
      ETag: `"${wp.id}-${given}"`,
      "X-Wallpaper-Date": wp.date,
      "X-Wallpaper-Size": given,
      "Access-Control-Allow-Origin": "*",
    },
  });
}

/**
 * 把某张壁纸的某个尺寸直接当图片返回（inline，不触发下载计数）。
 * /today.webp、/today-4k.webp 共用这一套逻辑。
 */
export function serveImage(req: Request, forceUhd = false) {
  const url = new URL(req.url);
  const date = (url.searchParams.get("date") || "").trim();
  const pick = forceUhd ? { field: "fileOrig", given: "uhd" } : pickField(url.searchParams.get("w"));
  if (!pick) return new Response("bad w (480 | 1280 | 1920 | uhd)", { status: 400 });

  const wp = date ? getWallpaperByDate(date) : getToday();
  if (!wp) return new Response("no wallpaper yet", { status: 404 });

  const rel = (wp as any)[pick.field] as string | null;
  if (!rel) return new Response(`该尺寸还没生成：${pick.given}`, { status: 404 });

  const abs = path.resolve(DATA_DIR, rel);
  if (!abs.startsWith(path.resolve(DATA_DIR)) || !fs.existsSync(abs)) {
    return new Response("file missing", { status: 404 });
  }
  return send(abs, typeOf(abs), wp, pick.given, date);
}

/**
 * 原图的 WebP 版本（/today-4k.webp）。
 * 原图存的是 jpg/png，这里按需转一次 WebP 并缓存到 data/images/uhd/，
 * 免得 .webp 地址返回的其实是 jpg；转换失败就退回原图。
 */
export async function serveUhdWebp(req: Request) {
  const url = new URL(req.url);
  const date = (url.searchParams.get("date") || "").trim();
  const wp = date ? getWallpaperByDate(date) : getToday();
  if (!wp) return new Response("no wallpaper yet", { status: 404 });

  const rel = (wp as any).fileOrig as string | null;
  if (!rel) return new Response("该尺寸还没生成：uhd", { status: 404 });
  const srcAbs = path.resolve(DATA_DIR, rel);
  if (!srcAbs.startsWith(path.resolve(DATA_DIR)) || !fs.existsSync(srcAbs)) {
    return new Response("file missing", { status: 404 });
  }
  if (path.extname(srcAbs).toLowerCase() === ".webp") {
    return send(srcAbs, "image/webp", wp, "uhd", date);
  }

  const cacheDir = path.join(DATA_DIR, "images", "uhd");
  const cacheName = `${wp.date}-${wp.mkt}-uhd.webp`.replace(/[^\w.-]/g, "_");
  const cacheAbs = path.join(cacheDir, cacheName);

  if (!fs.existsSync(cacheAbs)) {
    const tmp = `${cacheAbs}.${process.pid}.tmp`;
    try {
      fs.mkdirSync(cacheDir, { recursive: true });
      await sharp(srcAbs).rotate().webp({ quality: 84, effort: 4 }).toFile(tmp);
      fs.renameSync(tmp, cacheAbs);
    } catch {
      try {
        if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
      } catch {
        /* 清临时文件失败无所谓 */
      }
      return send(srcAbs, typeOf(srcAbs), wp, "uhd", date);
    }
  }
  return send(cacheAbs, "image/webp", wp, "uhd", date);
}
