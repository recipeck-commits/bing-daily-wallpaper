import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { DATA_DIR } from "@/lib/db";

export const dynamic = "force-dynamic";

/** 只允许图片扩展名，避免任意文件被当作静态资源读出 */
const TYPES: Record<string, string> = {
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".avif": "image/avif",
};

/** 只对外暴露 images/ 子目录；app.db、.session-secret、backups 一律不可读 */
const PUBLIC_PREFIX = "images";

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ path: string[] }> },
) {
  const { path: parts } = await ctx.params;
  if (!Array.isArray(parts) || parts.length < 2) {
    return new Response("forbidden", { status: 403 });
  }
  for (const seg of parts) {
    // 拒绝空段、点段、隐藏文件（.session-secret / .env 之类）与非法字符
    if (!seg || seg === "." || seg === ".." || seg.startsWith(".")) {
      return new Response("forbidden", { status: 403 });
    }
    if (/[\\\0]/.test(seg)) return new Response("forbidden", { status: 403 });
  }
  if (parts[0] !== PUBLIC_PREFIX) {
    return new Response("forbidden", { status: 403 });
  }

  const ext = path.extname(parts[parts.length - 1]).toLowerCase();
  const type = TYPES[ext];
  if (!type) return new Response("forbidden", { status: 403 });

  const root = path.resolve(DATA_DIR);
  const abs = path.resolve(root, ...parts);
  if (!abs.startsWith(path.join(root, PUBLIC_PREFIX) + path.sep)) {
    return new Response("forbidden", { status: 403 });
  }

  let stat: fs.Stats;
  try {
    stat = await fs.promises.stat(abs);
  } catch {
    return new Response("not found", { status: 404 });
  }
  if (!stat.isFile()) return new Response("not found", { status: 404 });

  const stream = Readable.toWeb(fs.createReadStream(abs)) as unknown as ReadableStream;
  return new Response(stream, {
    headers: {
      "Content-Type": type,
      "Content-Length": String(stat.size),
      "Content-Disposition": "inline",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
