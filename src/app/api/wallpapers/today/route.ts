import { getToday } from "@/lib/queries";
import { checkApiAccess, json } from "@/lib/apikey";
import { publicShape } from "@/lib/public";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const denied = checkApiAccess(req);
  if (denied) return denied;
  const wp = getToday();
  if (!wp) return json({ error: "还没有壁纸" }, { status: 404 });
  return json(publicShape(wp));
}
