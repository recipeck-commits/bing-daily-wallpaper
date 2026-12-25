import { getCalendar } from "@/lib/queries";
import { checkApiAccess, json } from "@/lib/apikey";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const denied = checkApiAccess(req);
  if (denied) return denied;
  const sp = new URL(req.url).searchParams;
  const now = new Date();
  const year = Number(sp.get("year")) || now.getFullYear();
  const month = Math.min(12, Math.max(1, Number(sp.get("month")) || now.getMonth() + 1));
  const { cells, firstWeekday } = getCalendar(year, month);
  return json({
    year,
    month,
    firstWeekday,
    days: cells.length,
    cells: cells.map((c) => ({
      date: c.date,
      id: c.wallpaper?.id ?? null,
      title: c.wallpaper?.titleZh || c.wallpaper?.title || null,
      location: c.wallpaper?.location ?? null,
      thumb: c.wallpaper?.file480 ? `/media/${c.wallpaper.file480}` : null,
    })),
  });
}
