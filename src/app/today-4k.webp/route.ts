import { serveUhdWebp } from "@/lib/direct";

export const dynamic = "force-dynamic";

/**
 * 今日原图直链（4K），真·WebP：首次访问时把原图转成 WebP 并缓存，之后直接发缓存。
 *   /today-4k.webp
 *   /today-4k.webp?date=2026-12-20
 */
export function GET(req: Request) {
  return serveUhdWebp(req);
}
