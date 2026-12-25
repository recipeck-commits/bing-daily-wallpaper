import { getWallpaperByDate } from "@/lib/queries";
import { checkApiAccess, json } from "@/lib/apikey";
import { publicShape } from "@/lib/public";

export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  ctx: { params: Promise<{ date: string }> },
) {
  const denied = checkApiAccess(req);
  if (denied) return denied;
  const { date } = await ctx.params;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return json({ error: "日期格式应为 YYYY-MM-DD" }, { status: 400 });
  }
  const wp = getWallpaperByDate(date);
  if (!wp) return json({ error: "没有这一天的壁纸" }, { status: 404 });
  return json(publicShape(wp));
}
