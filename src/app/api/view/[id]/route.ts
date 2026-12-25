import { incrementView, getWallpaperById } from "@/lib/queries";
import { clientIp, hit } from "@/lib/ratelimit";

export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  // 同一 IP 同一张图 10 分钟内只计一次，挡住脚本刷浏览量
  if (!hit(`view:${clientIp(req)}:${id}`, 1, 10 * 60 * 1000)) {
    return Response.json({ ok: true, counted: false });
  }
  try {
    if (getWallpaperById(id)) incrementView(id);
  } catch {
    /* 计数失败不影响页面 */
  }
  return Response.json({ ok: true });
}
