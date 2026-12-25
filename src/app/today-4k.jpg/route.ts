import { serveImage } from "@/lib/direct";

export const dynamic = "force-dynamic";

/** 今日原图直链的 jpg 别名（原图本身就是 jpg，扩展名对得上） */
export function GET(req: Request) {
  return serveImage(req, true);
}
