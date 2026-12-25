import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { getWallpaperById, incrementDownload } from "@/lib/queries";
import { clientIp, hit } from "@/lib/ratelimit";
import { DATA_DIR } from "@/lib/db";

export const dynamic = "force-dynamic";

const SIZES: Record<string, string> = {
  uhd: "fileOrig",
  "1920": "file1920",
  "1280": "file1280",
  "480": "file480",
};

export async function GET(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  const url = new URL(req.url);
  const size = (url.searchParams.get("size") || "uhd").toLowerCase();
  const field = SIZES[size];
  if (!field) return new Response("bad size", { status: 400 });

  const wp = getWallpaperById(id);
  if (!wp) return new Response("not found", { status: 404 });

  const rel = (wp as any)[field] as string | null;
  if (!rel) return new Response("该尺寸尚未生成", { status: 404 });

  const abs = path.resolve(DATA_DIR, rel);
  if (!abs.startsWith(path.resolve(DATA_DIR)) || !fs.existsSync(abs)) {
    return new Response("file missing", { status: 404 });
  }

  // 同一 IP 同一张图 10 分钟内只计一次下载，避免脚本刷量
  if (hit(`dl:${clientIp(req)}:${wp.id}`, 1, 10 * 60 * 1000)) incrementDownload(wp.id);

  const ext = path.extname(abs);
  const name =
    [wp.date, wp.titleZh || wp.title || wp.location || "bing-wallpaper"]
      .filter(Boolean)
      .join("-")
      .replace(/[\\/:*?"<>|]/g, "") + ext;
  const stat = fs.statSync(abs);
  const stream = Readable.toWeb(fs.createReadStream(abs)) as unknown as ReadableStream;

  return new Response(stream, {
    headers: {
      "Content-Type": ext === ".webp" ? "image/webp" : "image/jpeg",
      "Content-Length": String(stat.size),
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(name)}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "public, max-age=86400",
    },
  });
}
