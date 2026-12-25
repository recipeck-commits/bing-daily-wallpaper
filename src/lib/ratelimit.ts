/**
 * 极简进程内限速：给公开的计数类接口挡住脚本刷量。
 * 单实例部署足够，重启即清零；不做分布式协调。
 */
type Bucket = { count: number; reset: number };

const buckets = new Map<string, Bucket>();
const MAX_KEYS = 20000;

export function hit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const cur = buckets.get(key);
  if (!cur || cur.reset <= now) {
    if (buckets.size > MAX_KEYS) buckets.clear();
    buckets.set(key, { count: 1, reset: now + windowMs });
    return true;
  }
  if (cur.count >= limit) return false;
  cur.count += 1;
  return true;
}

export function clientIp(req: Request): string {
  const h = req.headers;
  const fwd = (h.get("x-forwarded-for") || "").split(",")[0].trim();
  return (
    fwd ||
    h.get("x-real-ip") ||
    h.get("cf-connecting-ip") ||
    "unknown"
  );
}
