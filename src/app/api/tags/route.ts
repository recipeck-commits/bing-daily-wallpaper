import { listTags } from "@/lib/queries";
import { checkApiAccess, json } from "@/lib/apikey";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const denied = checkApiAccess(req);
  if (denied) return denied;
  return json({ items: listTags() });
}
