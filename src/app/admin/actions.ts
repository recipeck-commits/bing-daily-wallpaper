"use server";

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { cookies, headers } from "next/headers";

import { DATA_DIR, all, isoDate, newId, nowIso, one, run } from "@/lib/db";
import { audit, ensureTag, setWallpaperTags } from "@/lib/queries";
import { getSettings, setSettings } from "@/lib/settings";
import {
  SESSION_COOKIE,
  getCurrentUser,
  hashPassword,
  requireRole,
  signSession,
  verifyPassword,
  type Role,
} from "@/lib/auth";
import { processImage } from "../../../scripts/lib/imaging.mjs";
import { appVersion } from "@/lib/version";
import {
  DEFAULT_GIT_REPO,
  checkRemote,
  pendingRequest,
  readStatus,
  readToken,
  saveToken,
  writeRequest,
} from "@/lib/upgrade";

/* ---------------- 小工具 ---------------- */

const FLASH = "bw_flash";

export type Flash = { kind: "ok" | "err"; title: string; body?: string };

async function setFlash(f: Flash) {
  const store = await cookies();
  store.set(FLASH, Buffer.from(JSON.stringify(f)).toString("base64url"), {
    httpOnly: true,
    sameSite: "lax",
    path: "/admin",
    maxAge: 45,
  });
}

export async function takeFlash(): Promise<Flash | null> {
  const store = await cookies();
  const raw = store.get(FLASH)?.value;
  if (!raw) return null;
  try {
    return JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as Flash;
  } catch {
    return null;
  }
}

const s = (fd: FormData, k: string, fallback = "") => {
  const v = fd.get(k);
  return typeof v === "string" ? v.trim() : fallback;
};
const n = (fd: FormData, k: string, fallback = 0) => {
  const v = Number(s(fd, k));
  return Number.isFinite(v) ? v : fallback;
};
const on = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return v === "on" || v === "1" || v === "true";
};
const csv = (fd: FormData, k: string) =>
  s(fd, k)
    .split(/[,，\s]+/)
    .map((x) => x.trim())
    .filter(Boolean);
/** 只接受真实的 YYYY-MM-DD，其余返回空串 */
const ymd = (raw: string) => {
  const m = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return "";
  const d = new Date(`${m[1]}-${m[2]}-${m[3]}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10) === raw ? raw : "";
};

async function ip(): Promise<string | undefined> {
  const h = await headers();
  return (
    h.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    h.get("x-real-ip") ||
    undefined
  );
}

/* ---------------- 登录 ---------------- */

const attempts = new Map<string, { count: number; until: number }>();

export interface LoginState {
  error?: string;
}

export async function signIn(
  _prev: LoginState | null,
  fd: FormData,
): Promise<LoginState> {
  const email = s(fd, "email").toLowerCase();
  const password = String(fd.get("password") ?? "");
  if (!email || !password) return { error: "请填写邮箱与密码" };

  const now = Date.now();
  const ipAddr = (await ip()) || "unknown";
  // 简单的过期清理：Map 只在进程内，避免被大量随机 email 撑爆
  if (attempts.size > 4096) {
    for (const [k, v] of attempts) if (v.until <= now) attempts.delete(k);
  }
  const gate = attempts.get(email);
  const ipGate = attempts.get(`ip:${ipAddr}`);
  if (
    (gate && gate.count >= 6 && gate.until > now) ||
    (ipGate && ipGate.count >= 30 && ipGate.until > now)
  ) {
    return { error: "尝试次数过多，请 5 分钟后再试" };
  }

  const row = one(
    "SELECT id, email, name, role, active, token_version, password_hash FROM admin_user WHERE lower(email) = ?",
    email,
  );
  const ok = row && Number(row.active) === 1 && verifyPassword(password, String(row.password_hash));
  if (!ok) {
    const until = now + 5 * 60 * 1000;
    attempts.set(email, { count: (gate?.count ?? 0) + 1, until });
    attempts.set(`ip:${ipAddr}`, { count: (ipGate?.count ?? 0) + 1, until });
    run(
      "INSERT INTO audit_log (id, actor_id, actor_name, action, target_type, target_id, meta, ip, created_at) VALUES (?,?,?,?,?,?,?,?,?)",
      newId("log"),
      null,
      email,
      "LOGIN_FAILED",
      "user",
      String(row?.id ?? email),
      null,
      ipAddr,
      nowIso(),
    );
    return { error: "账号或密码不正确" };
  }

  attempts.delete(email);
  const token = signSession({
    id: String(row.id),
    email: String(row.email),
    name: String(row.name || ""),
    role: String(row.role) as Role,
    tokenVersion: Number(row.token_version),
  });
  const store = await cookies();
  // HTTPS 下才加 secure（内网 http 加了会导致收不到 cookie）
  const h = await headers();
  const proto = (h.get("x-forwarded-proto") || "http").split(",")[0].trim();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: proto === "https",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 14,
  });
  run("UPDATE admin_user SET last_login_at = ? WHERE id = ?", nowIso(), String(row.id));
  audit(
    { id: String(row.id), name: String(row.name || ""), email: String(row.email) },
    "LOGIN",
    "user",
    String(row.id),
    undefined,
    await ip(),
  );
  redirect("/admin");
}

export async function signOut() {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
  redirect("/admin/login");
}

/* ---------------- 壁纸 ---------------- */

function touchFront() {
  revalidatePath("/");
  revalidatePath("/archive");
  revalidatePath("/calendar");
  revalidatePath("/tags");
}

export async function saveWallpaper(fd: FormData) {
  const user = await requireRole("EDITOR");
  const id = s(fd, "id");
  if (!id) redirect("/admin/wallpapers");

  const fields = {
    title: s(fd, "title"),
    title_zh: s(fd, "title_zh"),
    location: s(fd, "location") || null,
    country: s(fd, "country") || null,
    description: s(fd, "description") || null,
    copyright: s(fd, "copyright"),
    copyright_url: s(fd, "copyright_url") || null,
    status: ["PUBLISHED", "DRAFT", "ARCHIVED"].includes(s(fd, "status"))
      ? s(fd, "status")
      : "DRAFT",
    featured: on(fd, "featured") ? 1 : 0,
    updated_at: nowIso(),
  };

  run(
    `UPDATE wallpaper SET title = ?, title_zh = ?, location = ?, country = ?, description = ?,
       copyright = ?, copyright_url = ?, status = ?, featured = ?, updated_at = ? WHERE id = ?`,
    fields.title,
    fields.title_zh,
    fields.location,
    fields.country,
    fields.description,
    fields.copyright,
    fields.copyright_url,
    fields.status,
    fields.featured,
    fields.updated_at,
    id,
  );
  setWallpaperTags(id, csv(fd, "tags"));
  audit(user, "WALLPAPER_UPDATE", "wallpaper", id, fields, await ip());
  touchFront();
  const row = one("SELECT date FROM wallpaper WHERE id = ?", id);
  if (row) revalidatePath(`/w/${row.date}`);
  revalidatePath("/admin/wallpapers");
  await setFlash({ kind: "ok", title: "已保存" });
  redirect(`/admin/wallpapers/${id}`);
}

export async function bulkWallpapers(fd: FormData) {
  const user = await requireRole("EDITOR");
  const ids = fd.getAll("ids").map(String).filter(Boolean);
  const op = s(fd, "op");
  if (!ids.length) {
    await setFlash({ kind: "err", title: "没有选中任何壁纸" });
    redirect("/admin/wallpapers");
  }
  if (op === "delete") {
    if (user.role === "EDITOR") {
      await setFlash({ kind: "err", title: "当前角色不能删除壁纸" });
      redirect("/admin/wallpapers");
    }
    for (const id of ids) {
      const row = one("SELECT file_orig, file_1920, file_1280, file_480 FROM wallpaper WHERE id = ?", id);
      run("DELETE FROM wallpaper WHERE id = ?", id);
      if (row) removeFiles([row.file_orig, row.file_1920, row.file_1280, row.file_480]);
    }
    audit(user, "WALLPAPER_DELETE", "wallpaper", ids.join(","), { count: ids.length }, await ip());
  } else if (op === "publish" || op === "draft" || op === "archive") {
    const status = op === "publish" ? "PUBLISHED" : op === "draft" ? "DRAFT" : "ARCHIVED";
    for (const id of ids) run("UPDATE wallpaper SET status = ? WHERE id = ?", status, id);
    audit(user, "WALLPAPER_STATUS", "wallpaper", ids.join(","), { status, count: ids.length }, await ip());
  } else if (op === "feature" || op === "unfeature") {
    const v = op === "feature" ? 1 : 0;
    for (const id of ids) run("UPDATE wallpaper SET featured = ? WHERE id = ?", v, id);
    audit(user, "WALLPAPER_FEATURED", "wallpaper", ids.join(","), { featured: v, count: ids.length }, await ip());
  } else {
    await setFlash({ kind: "err", title: "未知操作" });
    redirect("/admin/wallpapers");
  }
  touchFront();
  revalidatePath("/admin/wallpapers");
  await setFlash({ kind: "ok", title: `已处理 ${ids.length} 张` });
  redirect("/admin/wallpapers");
}

function removeFiles(paths: (string | null | undefined)[]) {
  for (const p of paths) {
    if (!p) continue;
    try {
      const abs = path.join(DATA_DIR, p);
      if (abs.startsWith(DATA_DIR) && fs.existsSync(abs)) fs.unlinkSync(abs);
    } catch {
      /* 文件删不掉不影响数据库 */
    }
  }
}

const MAX_UPLOAD = 30 * 1024 * 1024;
const OK_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"];

export async function uploadWallpaper(fd: FormData) {
  const user = await requireRole("EDITOR");
  const back = "/admin/wallpapers/new";
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) {
    await setFlash({ kind: "err", title: "请选择一张图片" });
    redirect(back);
  }
  if (file.size > MAX_UPLOAD) {
    await setFlash({ kind: "err", title: "图片大于 30MB，请先压缩" });
    redirect(back);
  }
  if (file.type && !OK_TYPES.includes(file.type)) {
    await setFlash({ kind: "err", title: "只支持 JPG / PNG / WebP 图片" });
    redirect(back);
  }

  const date = s(fd, "date") || isoDate();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    await setFlash({ kind: "err", title: "日期格式应为 YYYY-MM-DD" });
    redirect(back);
  }
  const mktRaw = s(fd, "mkt") || getSettings().default_mkt || "zh-CN";
  // mkt 会进图片文件名，必须是 xx-XX 形式的市场码，否则回落到默认市场
  const mkt = /^[A-Za-z]{2,3}(-[A-Za-z]{2,4})?$/.test(mktRaw)
    ? mktRaw
    : getSettings().default_mkt || "zh-CN";
  if (one("SELECT id FROM wallpaper WHERE date = ? AND mkt = ?", date, mkt)) {
    await setFlash({ kind: "err", title: "这一天已有壁纸，请到编辑页替换图片" });
    redirect(back);
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const meta = await processImage({
    buffer,
    date,
    mkt,
    dataDir: DATA_DIR,
    retention: getSettings().sync_retention || "all",
  });

  const id = newId("wp");
  const ts = nowIso();
  run(
    `INSERT INTO wallpaper (id, date, mkt, title, title_zh, location, country, description, copyright,
       copyright_url, urlbase, file_orig, file_1920, file_1280, file_480, lqip, width, height, bytes,
       dominant, palette, status, featured, views, downloads, source, created_at, updated_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,NULL,?,?,?,?,?,?,?,?,?,?,?,0,0,0,'upload',?,?)`,
    id,
    date,
    mkt,
    s(fd, "title"),
    s(fd, "title_zh") || null,
    s(fd, "location") || null,
    s(fd, "country") || null,
    s(fd, "description") || null,
    s(fd, "copyright"),
    s(fd, "copyright_url") || null,
    meta.fileOrig,
    meta.files["1920"],
    meta.files["1280"],
    meta.files["480"],
    meta.lqip,
    meta.width,
    meta.height,
    meta.bytes,
    meta.dominant,
    JSON.stringify(meta.palette),
    s(fd, "status") === "PUBLISHED" ? "PUBLISHED" : "DRAFT",
    ts,
    ts,
  );
  const tags = csv(fd, "tags");
  if (tags.length) setWallpaperTags(id, tags);
  audit(user, "WALLPAPER_CREATE", "wallpaper", id, { date, mkt, bytes: meta.bytes }, await ip());
  touchFront();
  revalidatePath("/admin/wallpapers");
  await setFlash({ kind: "ok", title: "已生成三档尺寸", body: `${meta.width}×${meta.height}` });
  redirect(`/admin/wallpapers/${id}`);
}

export async function replaceImage(fd: FormData) {
  const user = await requireRole("EDITOR");
  const id = s(fd, "id");
  const row = id ? one("SELECT * FROM wallpaper WHERE id = ?", id) : null;
  if (!row) redirect("/admin/wallpapers");
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) {
    await setFlash({ kind: "err", title: "请选择一张图片" });
    redirect(`/admin/wallpapers/${id}`);
  }
  if (file.size > MAX_UPLOAD) {
    await setFlash({ kind: "err", title: "图片大于 30MB" });
    redirect(`/admin/wallpapers/${id}`);
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const meta = await processImage({
    buffer,
    date: String(row.date),
    mkt: String(row.mkt),
    dataDir: DATA_DIR,
    retention: getSettings().sync_retention || "all",
  });
  const before = [row.file_orig, row.file_1920, row.file_1280, row.file_480].filter(Boolean) as string[];
  const after = [meta.fileOrig, meta.files["1920"], meta.files["1280"], meta.files["480"]].filter(Boolean) as string[];
  removeFiles(before.filter((p) => !after.includes(p)));

  run(
    `UPDATE wallpaper SET file_orig = ?, file_1920 = ?, file_1280 = ?, file_480 = ?, lqip = ?,
       width = ?, height = ?, bytes = ?, dominant = ?, palette = ?, updated_at = ? WHERE id = ?`,
    meta.fileOrig,
    meta.files["1920"],
    meta.files["1280"],
    meta.files["480"],
    meta.lqip,
    meta.width,
    meta.height,
    meta.bytes,
    meta.dominant,
    JSON.stringify(meta.palette),
    nowIso(),
    id,
  );
  audit(user, "WALLPAPER_REPLACE_IMAGE", "wallpaper", id, { w: meta.width, h: meta.height }, await ip());
  touchFront();
  await setFlash({ kind: "ok", title: "图片已替换" });
  redirect(`/admin/wallpapers/${id}`);
}

/* ---------------- 标签 ---------------- */

export async function renameTag(fd: FormData) {
  const user = await requireRole("ADMIN");
  const id = s(fd, "id");
  const name = s(fd, "name");
  if (!id || !name) redirect("/admin/tags");
  run("UPDATE tag SET name = ? WHERE id = ?", name, id);
  audit(user, "TAG_RENAME", "tag", id, { name }, await ip());
  touchFront();
  revalidatePath("/admin/tags");
  await setFlash({ kind: "ok", title: "标签已改名" });
  redirect("/admin/tags");
}

export async function deleteTag(fd: FormData) {
  const user = await requireRole("ADMIN");
  const id = s(fd, "id");
  if (!id) redirect("/admin/tags");
  run("DELETE FROM tag WHERE id = ?", id);
  audit(user, "TAG_DELETE", "tag", id, undefined, await ip());
  touchFront();
  revalidatePath("/admin/tags");
  await setFlash({ kind: "ok", title: "标签已删除" });
  redirect("/admin/tags");
}

export async function mergeTag(fd: FormData) {
  const user = await requireRole("ADMIN");
  const from = s(fd, "from");
  const to = s(fd, "to");
  if (!from || !to || from === to) redirect("/admin/tags");
  const target = one("SELECT id FROM tag WHERE name = ?", to) ?? { id: ensureTag(to).id };
  const targetId = String(target.id);
  for (const r of all("SELECT wallpaper_id FROM wallpaper_tag WHERE tag_id = ?", from)) {
    run(
      "INSERT OR IGNORE INTO wallpaper_tag (wallpaper_id, tag_id) VALUES (?,?)",
      String(r.wallpaper_id),
      targetId,
    );
  }
  run("DELETE FROM tag WHERE id = ?", from);
  audit(user, "TAG_MERGE", "tag", from, { into: to }, await ip());
  touchFront();
  revalidatePath("/admin/tags");
  await setFlash({ kind: "ok", title: "已合并" });
  redirect("/admin/tags");
}

/* ---------------- 同步 ---------------- */

export async function runSync(fd: FormData) {
  const user = await requireRole("ADMIN");
  const days = Math.min(15, Math.max(1, n(fd, "days", 8)));
  const mkts = s(fd, "mkts") || getSettings().sync_mkts || "zh-CN";
  const force = on(fd, "force");
  const from = ymd(s(fd, "from"));
  const to = ymd(s(fd, "to"));
  const isBackfill = Boolean(from);

  if (isBackfill && to && to < from) {
    await setFlash({ kind: "err", title: "日期区间不对", body: "结束日期不能早于开始日期" });
    redirect("/admin/sync");
  }

  const args = [path.join(process.cwd(), "scripts", "sync.mjs"), "--mkts", mkts, "--quiet"];
  if (isBackfill) {
    args.push("--from", from);
    if (to) args.push("--to", to);
  } else {
    args.push("--days", String(days));
  }
  if (force) args.push("--force");

  const child = spawn(process.execPath, args, {
    cwd: process.cwd(),
    detached: true,
    stdio: "ignore",
    env: { ...process.env, WALLPAPER_DATA_DIR: DATA_DIR },
    windowsHide: true,
  });
  child.unref();

  audit(user, "SYNC_START", "sync", isBackfill ? "backfill" : "manual", { days, from, to, mkts, force }, await ip());
  await setFlash(
    isBackfill
      ? {
          kind: "ok",
          title: "历史补抓已开始",
          body: `${from} ~ ${to || "今天"}，每天一张 4K 原图，请 1–3 分钟后回来看结果`,
        }
      : { kind: "ok", title: "同步已开始", body: "约 1–2 分钟后回来看结果" },
  );
  revalidatePath("/admin/sync");
  redirect("/admin/sync");
}

export async function saveSyncSettings(fd: FormData) {
  const user = await requireRole("ADMIN");
  setSettings({
    sync_enabled: on(fd, "sync_enabled") ? "1" : "0",
    sync_hour: String(Math.min(23, Math.max(0, n(fd, "sync_hour", 7)))),
    sync_mkts: csv(fd, "sync_mkts").join(",") || "zh-CN",
    sync_retention: ["all", "no-orig"].includes(s(fd, "sync_retention"))
      ? s(fd, "sync_retention")
      : "all",
  });
  audit(user, "SETTINGS_SYNC", "setting", "sync", undefined, await ip());
  revalidatePath("/admin/sync");
  await setFlash({ kind: "ok", title: "同步设置已保存" });
  redirect("/admin/sync");
}

/* ---------------- 站点设置 ---------------- */

export async function saveSiteSettings(fd: FormData) {
  const user = await requireRole("OWNER");
  setSettings({
    site_title: s(fd, "site_title") || "今日之图",
    site_subtitle: s(fd, "site_subtitle"),
    site_desc: s(fd, "site_desc"),
    site_icp: s(fd, "site_icp"),
    footer_note: s(fd, "footer_note"),
    page_size: String(Math.min(96, Math.max(6, n(fd, "page_size", 24)))),
    public_api: on(fd, "public_api") ? "1" : "0",
    watermark: on(fd, "watermark") ? "1" : "0",
    default_mkt: s(fd, "default_mkt") || "zh-CN",
    bg_mode: ["today", "wallpaper", "color", "none"].includes(s(fd, "bg_mode")) ? s(fd, "bg_mode") : "today",
    bg_date: s(fd, "bg_date"),
    bg_blur: String(Math.min(60, Math.max(0, n(fd, "bg_blur", 22)))),
    bg_dim: String(Math.min(95, Math.max(0, n(fd, "bg_dim", 75)))),
    bg_fixed: on(fd, "bg_fixed") ? "1" : "0",
    bg_color: s(fd, "bg_color") || "#08090B",
    weather_enabled: on(fd, "weather_enabled") ? "1" : "0",
    weather_city: s(fd, "weather_city") || "温州",
  });
  audit(user, "SETTINGS_SITE", "setting", "site", undefined, await ip());
  revalidatePath("/", "layout");
  revalidatePath("/admin/settings");
  await setFlash({ kind: "ok", title: "站点设置已保存" });
  redirect("/admin/settings");
}

/** 关于页：标题、导语、正文（Markdown 子集 + 占位符） */
export async function saveAboutPage(fd: FormData) {
  const user = await requireRole("EDITOR");
  const body = String(fd.get("about_body") ?? "").replace(/\r\n/g, "\n").slice(0, 20000);
  setSettings({
    about_kicker: s(fd, "about_kicker") || "About",
    about_title: s(fd, "about_title") || "关于这个站",
    about_lede: s(fd, "about_lede"),
    about_body: body,
  });
  audit(user, "SETTINGS_ABOUT", "setting", "about", undefined, await ip());
  revalidatePath("/about");
  revalidatePath("/admin/about");
  await setFlash({ kind: "ok", title: "关于页已保存", body: "前台 /about 已更新" });
  redirect("/admin/about");
}

/* ---------------- 用户 ---------------- */

export async function createUser(fd: FormData) {
  const user = await requireRole("OWNER");
  const email = s(fd, "email").toLowerCase();
  const name = s(fd, "name");
  const role = s(fd, "role") as Role;
  const password = String(fd.get("password") ?? "");
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    await setFlash({ kind: "err", title: "邮箱格式不正确" });
    redirect("/admin/users");
  }
  if (password.length < 8) {
    await setFlash({ kind: "err", title: "密码至少 8 位" });
    redirect("/admin/users");
  }
  if (!["OWNER", "ADMIN", "EDITOR"].includes(role)) {
    await setFlash({ kind: "err", title: "角色不合法" });
    redirect("/admin/users");
  }
  if (one("SELECT id FROM admin_user WHERE lower(email) = ?", email)) {
    await setFlash({ kind: "err", title: "该邮箱已存在" });
    redirect("/admin/users");
  }
  const id = newId("usr");
  run(
    "INSERT INTO admin_user (id, email, name, role, password_hash, active, token_version, created_at) VALUES (?,?,?,?,?,1,0,?)",
    id,
    email,
    name,
    role,
    hashPassword(password),
    nowIso(),
  );
  audit(user, "USER_CREATE", "user", id, { email, role }, await ip());
  revalidatePath("/admin/users");
  await setFlash({ kind: "ok", title: "账号已创建" });
  redirect("/admin/users");
}

export async function updateUser(fd: FormData) {
  const actor = await requireRole("OWNER");
  const id = s(fd, "id");
  const row = id ? one("SELECT * FROM admin_user WHERE id = ?", id) : null;
  if (!row) redirect("/admin/users");

  const action = s(fd, "action");
  if (action === "reset") {
    const typed = String(fd.get("password") ?? "");
    const pwd = typed.length >= 8 ? typed : crypto.randomBytes(6).toString("base64url").slice(0, 10);
    run(
      "UPDATE admin_user SET password_hash = ?, token_version = token_version + 1 WHERE id = ?",
      hashPassword(pwd),
      id,
    );
    audit(actor, "USER_RESET_PASSWORD", "user", id, undefined, await ip());
    await setFlash({
      kind: "ok",
      title: "密码已重置",
      body: typed.length >= 8 ? "请把新密码告知本人" : `新密码：${pwd}（只显示这一次）`,
    });
  } else if (action === "toggle") {
    if (String(row.role) === "OWNER" && String(row.id) === actor.id) {
      await setFlash({ kind: "err", title: "不能停用自己的账号" });
    } else {
      const active = Number(row.active) === 1 ? 0 : 1;
      run("UPDATE admin_user SET active = ?, token_version = token_version + 1 WHERE id = ?", active, id);
      audit(actor, "USER_TOGGLE", "user", id, { active }, await ip());
      await setFlash({ kind: "ok", title: active ? "已启用" : "已停用" });
    }
  } else if (action === "role") {
    const role = s(fd, "role") as Role;
    if (!["OWNER", "ADMIN", "EDITOR"].includes(role)) {
      await setFlash({ kind: "err", title: "角色不合法" });
    } else if (String(row.id) === actor.id && role !== "OWNER") {
      await setFlash({ kind: "err", title: "不能降低自己的角色" });
    } else {
      run("UPDATE admin_user SET role = ?, token_version = token_version + 1 WHERE id = ?", role, id);
      audit(actor, "USER_ROLE", "user", id, { role }, await ip());
      await setFlash({ kind: "ok", title: "角色已更新" });
    }
  } else if (action === "profile") {
    run("UPDATE admin_user SET name = ? WHERE id = ?", s(fd, "name"), id);
    audit(actor, "USER_UPDATE", "user", id, undefined, await ip());
    await setFlash({ kind: "ok", title: "资料已更新" });
  }
  revalidatePath("/admin/users");
  redirect("/admin/users");
}

export async function changeOwnPassword(fd: FormData) {
  const user = await getCurrentUser();
  if (!user) redirect("/admin/login");
  const current = String(fd.get("current") ?? "");
  const next = String(fd.get("next") ?? "");
  const row = one("SELECT password_hash FROM admin_user WHERE id = ?", user.id);
  if (!row || !verifyPassword(current, String(row.password_hash))) {
    await setFlash({ kind: "err", title: "当前密码不正确" });
    redirect("/admin/account");
  }
  if (next.length < 8) {
    await setFlash({ kind: "err", title: "新密码至少 8 位" });
    redirect("/admin/account");
  }
  run(
    "UPDATE admin_user SET password_hash = ?, token_version = token_version + 1 WHERE id = ?",
    hashPassword(next),
    user.id,
  );
  audit(user, "USER_PASSWORD_SELF", "user", user.id, undefined, await ip());
  const store = await cookies();
  store.delete(SESSION_COOKIE);
  redirect("/admin/login?changed=1");
}

/* ---------------- API 密钥 ---------------- */

export async function createApiKey(fd: FormData) {
  const user = await requireRole("ADMIN");
  const name = s(fd, "name") || "未命名密钥";
  const raw = `bwk_${crypto.randomBytes(24).toString("base64url")}`;
  const hash = crypto.createHash("sha256").update(raw).digest("hex");
  const prefix = raw.slice(0, 12);
  const id = newId("key");
  run(
    "INSERT INTO api_key (id, name, prefix, key_hash, scopes, created_at) VALUES (?,?,?,?,?,?)",
    id,
    name,
    prefix,
    hash,
    "read",
    nowIso(),
  );
  audit(user, "APIKEY_CREATE", "api_key", id, { name }, await ip());
  revalidatePath("/admin/api-keys");
  await setFlash({ kind: "ok", title: "密钥已生成", body: raw });
  redirect("/admin/api-keys");
}

export async function toggleApiKey(fd: FormData) {
  const user = await requireRole("ADMIN");
  const id = s(fd, "id");
  const row = id ? one("SELECT revoked_at FROM api_key WHERE id = ?", id) : null;
  if (row) {
    run(
      "UPDATE api_key SET revoked_at = ? WHERE id = ?",
      row.revoked_at ? null : nowIso(),
      id,
    );
    audit(user, "APIKEY_TOGGLE", "api_key", id, undefined, await ip());
  }
  revalidatePath("/admin/api-keys");
  redirect("/admin/api-keys");
}

export async function deleteApiKey(fd: FormData) {
  const user = await requireRole("OWNER");
  const id = s(fd, "id");
  if (id) {
    run("DELETE FROM api_key WHERE id = ?", id);
    audit(user, "APIKEY_DELETE", "api_key", id, undefined, await ip());
  }
  revalidatePath("/admin/api-keys");
  await setFlash({ kind: "ok", title: "密钥已删除" });
  redirect("/admin/api-keys");
}

/* ---------------- 备份 ---------------- */

export async function backupNow() {
  const user = await requireRole("OWNER");
  const dir = path.join(DATA_DIR, "backups");
  fs.mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const file = path.join(dir, `app-${stamp}.db`);
  run("VACUUM INTO ?", file);
  const size = fs.statSync(file).size;
  audit(user, "BACKUP", "system", file, { size }, await ip());
  revalidatePath("/admin/settings");
  await setFlash({
    kind: "ok",
    title: "备份已生成",
    body: `data/backups/${path.basename(file)} · ${(size / 1024 / 1024).toFixed(1)}MB`,
  });
  redirect("/admin/settings");
}

export async function deleteBackup(fd: FormData) {
  const user = await requireRole("OWNER");
  const name = s(fd, "name");
  const safe =
    name &&
    /^[\w-][\w.-]*$/.test(name) &&
    !name.includes("..") &&
    name !== "." &&
    path.basename(name) === name;
  if (safe) {
    const abs = path.join(DATA_DIR, "backups", name);
    if (abs.startsWith(path.join(DATA_DIR, "backups") + path.sep) && fs.existsSync(abs)) fs.unlinkSync(abs);
    audit(user, "BACKUP_DELETE", "system", name, undefined, await ip());
  }
  revalidatePath("/admin/settings");
  redirect("/admin/settings");
}

/* ---------------- 远程升级 ---------------- */

/** 升级页的两项配置：仓库 slug；令牌只落到 data/upgrade/git-token（600 权限），不进数据库 */
export async function saveUpgradeSettings(fd: FormData) {
  const user = await requireRole("OWNER");
  const repo = s(fd, "git_repo").replace(/[^\w.\/-]/g, "") || DEFAULT_GIT_REPO;
  setSettings({ git_repo: repo });

  const token = s(fd, "git_token");
  if (on(fd, "git_token_clear")) {
    saveToken("");
    audit(user, "UPGRADE_TOKEN_CLEAR", "system", repo, undefined, await ip());
  } else if (token) {
    saveToken(token);
    audit(user, "UPGRADE_TOKEN_SET", "system", repo, { len: token.length }, await ip());
  }

  revalidatePath("/admin/upgrade");
  await setFlash({ kind: "ok", title: "升级配置已保存", body: repo });
  redirect("/admin/upgrade");
}

/** 点『立即升级』：只写一个请求文件，真正拉代码重建由 sidecar 做 */
export async function requestUpgrade(_fd: FormData) {
  const user = await requireRole("OWNER");

  const st = readStatus();
  if (st && (st.state === "running" || st.state === "building")) {
    await setFlash({ kind: "err", title: "正在升级中", body: "等这一轮跑完再点", });
    redirect("/admin/upgrade");
  }
  const pending = pendingRequest();
  if (pending) {
    await setFlash({ kind: "err", title: "已有排队的升级请求", body: `提交于 ${pending.at}，执行器会在 2 秒内取走` });
    redirect("/admin/upgrade");
  }

  const settings = getSettings();
  const repo = settings.git_repo || DEFAULT_GIT_REPO;
  const ver = appVersion();
  const info = await checkRemote(repo, ver.sha, readToken());
  const target = info.ok ? (info.head?.sha ?? "") : "";

  const id = writeRequest(user.email, target);
  audit(user, "UPGRADE_REQUEST", "system", id, { repo, from: ver.sha, target }, await ip());
  revalidatePath("/admin/upgrade");
  await setFlash({
    kind: "ok",
    title: "升级已开始",
    body: target ? `目标版本 ${target.slice(0, 7)}，构建期间本站会中断 1–3 分钟` : "构建期间本站会中断 1–3 分钟",
  });
  redirect("/admin/upgrade");
}
