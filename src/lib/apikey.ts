import crypto from "node:crypto";
import { one, run } from "./db";
import { getSettings } from "./settings";

export function hashKey(key: string): string {
  return crypto.createHash("sha256").update(key).digest("hex");
}

export function generateKey(): { key: string; prefix: string; hash: string } {
  const raw = crypto.randomBytes(24).toString("base64url");
  const key = `bk_${raw}`;
  return { key, prefix: key.slice(0, 10), hash: hashKey(key) };
}

/** 站点关闭公开访问时，校验请求头里的 X-API-Key */
export function checkApiAccess(req: Request): Response | null {
  const s = getSettings();
  if (s.public_api !== "0") return null;

  const header = req.headers.get("x-api-key") || "";
  const queryKey = new URL(req.url).searchParams.get("key") || "";
  const key = header || queryKey;
  if (!key) {
    return Response.json(
      { error: "该站点需要 API 密钥，请在请求头带上 X-API-Key" },
      { status: 401 },
    );
  }
  const row = one(
    "SELECT id, revoked_at FROM api_key WHERE key_hash = ?",
    hashKey(key.trim()),
  );
  if (!row || row.revoked_at) {
    return Response.json({ error: "密钥无效或已吊销" }, { status: 401 });
  }
  run("UPDATE api_key SET last_used_at = ? WHERE id = ?", new Date().toISOString(), row.id);
  return null;
}

export const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,OPTIONS",
  "Access-Control-Allow-Headers": "X-API-Key,Content-Type",
};

export function json(data: unknown, init?: ResponseInit) {
  return Response.json(data, {
    ...init,
    headers: {
      ...CORS,
      "Cache-Control": "public, max-age=60",
      ...(init?.headers || {}),
    },
  });
}
