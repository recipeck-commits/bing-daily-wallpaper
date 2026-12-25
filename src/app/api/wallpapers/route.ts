import { listWallpapers } from "@/lib/queries";
import { checkApiAccess, json, CORS } from "@/lib/apikey";
import { publicShape } from "@/lib/public";

export const dynamic = "force-dynamic";

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}

export async function GET(req: Request) {
  const denied = checkApiAccess(req);
  if (denied) return denied;

  const sp = new URL(req.url).searchParams;
  const page = Number(sp.get("page") || 1);
  const limit = Number(sp.get("limit") || 24);
  const { items, total } = listWallpapers({
    status: "PUBLISHED",
    page,
    limit,
    tag: sp.get("tag") || undefined,
    year: sp.get("year") || undefined,
    q: sp.get("q") || undefined,
    featured: sp.get("featured") === "1" || undefined,
  });

  return json({
    items: items.map(publicShape),
    total,
    page: Math.max(1, page),
    limit: Math.min(96, Math.max(1, limit)),
  });
}
