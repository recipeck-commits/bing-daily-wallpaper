import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { cookies } from "next/headers";
import { DATA_DIR, one } from "./db";

export const SESSION_COOKIE = "bw_session";
const SESSION_TTL_SEC = 60 * 60 * 24 * 14;

export type Role = "OWNER" | "ADMIN" | "EDITOR";

export interface CurrentUser {
  id: string;
  email: string;
  name: string;
  role: Role;
  tokenVersion: number;
}

/* ---------------- 密码 ---------------- */

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16);
  const key = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$16384$8$1$${salt.toString("base64url")}$${key.toString("base64url")}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  try {
    const [algo, N, r, p, saltB64, keyB64] = stored.split("$");
    if (algo !== "scrypt") return false;
    const salt = Buffer.from(saltB64, "base64url");
    const expected = Buffer.from(keyB64, "base64url");
    const key = crypto.scryptSync(password, salt, expected.length, {
      N: Number(N),
      r: Number(r),
      p: Number(p),
    });
    return crypto.timingSafeEqual(key, expected);
  } catch {
    return false;
  }
}

/* ---------------- 会话签名 ---------------- */

function secret(): Buffer {
  const file = path.join(DATA_DIR, ".session-secret");
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(file)) {
    fs.writeFileSync(file, crypto.randomBytes(48).toString("hex"), { mode: 0o600 });
  }
  return Buffer.from(fs.readFileSync(file, "utf8").trim(), "hex");
}

export function signSession(user: CurrentUser): string {
  const payload = {
    uid: user.id,
    role: user.role,
    tv: user.tokenVersion,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SEC,
  };
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto.createHmac("sha256", secret()).update(body).digest("base64url");
  return `${body}.${sig}`;
}

export function verifySession(token: string | undefined | null): {
  uid: string;
  role: Role;
  tv: number;
  exp: number;
} | null {
  if (!token || !token.includes(".")) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const expect = crypto
    .createHmac("sha256", secret())
    .update(body)
    .digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expect);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (!p?.uid || !p?.exp || p.exp < Math.floor(Date.now() / 1000)) return null;
    return p;
  } catch {
    return null;
  }
}

/* ---------------- 当前用户 ---------------- */

export async function getCurrentUser(): Promise<CurrentUser | null> {
  const store = await cookies();
  const payload = verifySession(store.get(SESSION_COOKIE)?.value);
  if (!payload) return null;
  const row = one(
    "SELECT id, email, name, role, active, token_version FROM admin_user WHERE id = ?",
    payload.uid,
  );
  if (!row || !row.active) return null;
  if (Number(row.token_version) !== payload.tv) return null;
  return {
    id: String(row.id),
    email: String(row.email),
    name: String(row.name || ""),
    role: String(row.role) as Role,
    tokenVersion: Number(row.token_version),
  };
}

export const ROLE_RANK: Record<Role, number> = { EDITOR: 1, ADMIN: 2, OWNER: 3 };

export function can(role: Role, min: Role): boolean {
  return ROLE_RANK[role] >= ROLE_RANK[min];
}

/** 管理操作的角色要求：删除/用户管理/密钥 需要 ADMIN，设置需要 OWNER */
export async function requireRole(min: Role): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) throw new UnauthorizedError();
  if (!can(user.role, min)) throw new ForbiddenError();
  return user;
}

export class UnauthorizedError extends Error {
  status = 401;
  constructor() {
    super("请先登录");
  }
}

export class ForbiddenError extends Error {
  status = 403;
  constructor() {
    super("当前角色无权执行该操作");
  }
}
