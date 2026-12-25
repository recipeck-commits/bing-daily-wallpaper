import { pickField, serveImage, serveUhdWebp } from "@/lib/direct";

export const dynamic = "force-dynamic";

/**
 * 今日壁纸直链，可直接放进 <img src>、电视盒子、壁纸 App。
 *   /today.webp                 默认 1920
 *   /today.webp?w=1280          指定宽度（480 / 1280 / 1920 / uhd）
 *   /today.webp?date=2026-12-20 指定某天
 */
export function GET(req: Request) {
  // 要 uhd 时走 WebP 转换，避免 .webp 地址发出 jpg
  if (pickField(new URL(req.url).searchParams.get("w"))?.given === "uhd") {
    return serveUhdWebp(req);
  }
  return serveImage(req, false);
}
