import { all, isoDate, one, run } from "./db";
import type { CurrentUser } from "./auth";
import { newId, nowIso } from "./db";

export type WallpaperStatus = "PUBLISHED" | "DRAFT" | "ARCHIVED";

export interface TagRef {
  id: string;
  name: string;
  slug: string;
}

export interface Wallpaper {
  id: string;
  date: string;
  mkt: string;
  title: string;
  titleZh: string | null;
  location: string | null;
  country: string | null;
  description: string | null;
  copyright: string;
  copyrightUrl: string | null;
  fileOrig: string | null;
  file1920: string | null;
  file1280: string | null;
  file480: string | null;
  lqip: string | null;
  width: number;
  height: number;
  bytes: number;
  dominant: string | null;
  palette: string[];
  status: WallpaperStatus;
  featured: boolean;
  views: number;
  downloads: number;
  source: string;
  createdAt: string;
  updatedAt: string;
  tags: TagRef[];
}

function parsePalette(raw: any): string[] {
  if (!raw) return [];
  try {
    const v = JSON.parse(String(raw));
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function mapWallpaper(row: any, tags: TagRef[] = []): Wallpaper {
  return {
    id: String(row.id),
    date: String(row.date),
    mkt: String(row.mkt),
    title: String(row.title || ""),
    titleZh: row.title_zh ?? null,
    location: row.location ?? null,
    country: row.country ?? null,
    description: row.description ?? null,
    copyright: String(row.copyright || ""),
    copyrightUrl: row.copyright_url ?? null,
    fileOrig: row.file_orig ?? null,
    file1920: row.file_1920 ?? null,
    file1280: row.file_1280 ?? null,
    file480: row.file_480 ?? null,
    lqip: row.lqip ?? null,
    width: Number(row.width || 0),
    height: Number(row.height || 0),
    bytes: Number(row.bytes || 0),
    dominant: row.dominant ?? null,
    palette: parsePalette(row.palette),
    status: String(row.status) as WallpaperStatus,
    featured: !!row.featured,
    views: Number(row.views || 0),
    downloads: Number(row.downloads || 0),
    source: String(row.source || "bing"),
    createdAt: String(row.created_at || ""),
    updatedAt: String(row.updated_at || ""),
    tags,
  };
}

function tagsFor(ids: string[]): Map<string, TagRef[]> {
  const map = new Map<string, TagRef[]>();
  if (!ids.length) return map;
  const placeholders = ids.map(() => "?").join(",");
  const rows = all(
    `SELECT wt.wallpaper_id AS wid, t.id, t.name, t.slug
       FROM wallpaper_tag wt JOIN tag t ON t.id = wt.tag_id
      WHERE wt.wallpaper_id IN (${placeholders})
      ORDER BY t.name`,
    ...ids,
  );
  for (const r of rows) {
    const list = map.get(String(r.wid)) ?? [];
    list.push({ id: String(r.id), name: String(r.name), slug: String(r.slug) });
    map.set(String(r.wid), list);
  }
  return map;
}

export interface ListOptions {
  status?: WallpaperStatus | "ALL";
  tag?: string;
  year?: string;
  q?: string;
  featured?: boolean;
  page?: number;
  limit?: number;
  order?: "date_desc" | "date_asc" | "views_desc" | "downloads_desc" | "created_desc";
}

export function listWallpapers(opts: ListOptions = {}): {
  items: Wallpaper[];
  total: number;
  page: number;
  limit: number;
} {
  const page = Math.max(1, opts.page ?? 1);
  const limit = Math.min(96, Math.max(1, opts.limit ?? 24));
  const where: string[] = [];
  const params: any[] = [];

  if (opts.status && opts.status !== "ALL") {
    where.push("w.status = ?");
    params.push(opts.status);
  }
  if (opts.featured) where.push("w.featured = 1");
  if (opts.year && /^\d{4}$/.test(opts.year)) {
    where.push("substr(w.date, 1, 4) = ?");
    params.push(opts.year);
  }
  if (opts.tag) {
    where.push(
      "w.id IN (SELECT wt.wallpaper_id FROM wallpaper_tag wt JOIN tag t ON t.id = wt.tag_id WHERE t.slug = ?)",
    );
    params.push(opts.tag);
  }
  if (opts.q) {
    const like = `%${opts.q}%`;
    where.push(
      "(w.title LIKE ? OR w.title_zh LIKE ? OR w.location LIKE ? OR w.country LIKE ? OR w.description LIKE ? OR w.copyright LIKE ?)",
    );
    params.push(like, like, like, like, like, like);
  }

  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const orderSql =
    opts.order === "date_asc"
      ? "ORDER BY w.date ASC, w.mkt ASC"
      : opts.order === "views_desc"
        ? "ORDER BY w.views DESC, w.date DESC"
        : opts.order === "downloads_desc"
          ? "ORDER BY w.downloads DESC, w.date DESC"
          : opts.order === "created_desc"
            ? "ORDER BY w.created_at DESC"
            : "ORDER BY w.date DESC, w.mkt ASC";

  const total = Number(
    one(`SELECT COUNT(*) AS c FROM wallpaper w ${whereSql}`, ...params)?.c ?? 0,
  );
  const rows = all(
    `SELECT w.* FROM wallpaper w ${whereSql} ${orderSql} LIMIT ? OFFSET ?`,
    ...params,
    limit,
    (page - 1) * limit,
  );
  const tags = tagsFor(rows.map((r) => String(r.id)));
  return {
    items: rows.map((r) => mapWallpaper(r, tags.get(String(r.id)) ?? [])),
    total,
    page,
    limit,
  };
}

export function getWallpaperById(id: string): Wallpaper | null {
  const row = one("SELECT * FROM wallpaper WHERE id = ?", id);
  if (!row) return null;
  return mapWallpaper(row, tagsFor([id]).get(id) ?? []);
}

export function getWallpaperByDate(date: string, mkt?: string): Wallpaper | null {
  const row = mkt
    ? one("SELECT * FROM wallpaper WHERE date = ? AND mkt = ?", date, mkt)
    : one(
        "SELECT * FROM wallpaper WHERE date = ? ORDER BY (status = 'PUBLISHED') DESC, mkt ASC LIMIT 1",
        date,
      );
  if (!row) return null;
  return mapWallpaper(row, tagsFor([String(row.id)]).get(String(row.id)) ?? []);
}

/** 今日一张：published 中日期不晚于今天的最近一张 */
export function getToday(): Wallpaper | null {
  const today = isoDate();
  const row = one(
    "SELECT * FROM wallpaper WHERE status = 'PUBLISHED' AND date <= ? ORDER BY date DESC LIMIT 1",
    today,
  );
  if (!row) return null;
  return mapWallpaper(row, tagsFor([String(row.id)]).get(String(row.id)) ?? []);
}

export function getLatest(limit = 7, excludeDate?: string): Wallpaper[] {
  const rows = all(
    `SELECT * FROM wallpaper WHERE status = 'PUBLISHED' ${excludeDate ? "AND date < ?" : ""}
     ORDER BY date DESC LIMIT ?`,
    ...(excludeDate ? [excludeDate, limit] : [limit]),
  );
  const tags = tagsFor(rows.map((r) => String(r.id)));
  return rows.map((r) => mapWallpaper(r, tags.get(String(r.id)) ?? []));
}

export function getNeighbors(date: string, mkt: string): {
  prev: Wallpaper | null;
  next: Wallpaper | null;
} {
  const prevRow = one(
    "SELECT * FROM wallpaper WHERE status = 'PUBLISHED' AND mkt = ? AND date < ? ORDER BY date DESC LIMIT 1",
    mkt,
    date,
  );
  const nextRow = one(
    "SELECT * FROM wallpaper WHERE status = 'PUBLISHED' AND mkt = ? AND date > ? ORDER BY date ASC LIMIT 1",
    mkt,
    date,
  );
  return {
    prev: prevRow ? mapWallpaper(prevRow) : null,
    next: nextRow ? mapWallpaper(nextRow) : null,
  };
}

/** 跨市场取某天前后最近的两张已发布壁纸（当天没有图时用来给前后导航） */
export function getNeighborsAny(date: string): {
  prev: Wallpaper | null;
  next: Wallpaper | null;
} {
  const prevRow = one(
    "SELECT * FROM wallpaper WHERE status = 'PUBLISHED' AND date < ? ORDER BY date DESC, mkt ASC LIMIT 1",
    date,
  );
  const nextRow = one(
    "SELECT * FROM wallpaper WHERE status = 'PUBLISHED' AND date > ? ORDER BY date ASC, mkt ASC LIMIT 1",
    date,
  );
  return {
    prev: prevRow ? mapWallpaper(prevRow) : null,
    next: nextRow ? mapWallpaper(nextRow) : null,
  };
}

export function getRelated(wp: Wallpaper, limit = 4): Wallpaper[] {
  const tagIds = wp.tags.map((t) => t.id);
  const seen = new Set<string>([wp.id]);
  const out: Wallpaper[] = [];
  if (tagIds.length) {
    const ph = tagIds.map(() => "?").join(",");
    const rows = all(
      `SELECT w.* FROM wallpaper w
         JOIN wallpaper_tag wt ON wt.wallpaper_id = w.id
        WHERE w.status = 'PUBLISHED' AND wt.tag_id IN (${ph}) AND w.id <> ?
        GROUP BY w.id ORDER BY COUNT(*) DESC, w.date DESC LIMIT ?`,
      ...tagIds,
      wp.id,
      limit,
    );
    for (const r of rows) {
      seen.add(String(r.id));
      out.push(mapWallpaper(r));
    }
  }
  if (out.length < limit) {
    const rows = all(
      "SELECT * FROM wallpaper WHERE status = 'PUBLISHED' AND id <> ? ORDER BY abs(julianday(date) - julianday(?)) ASC LIMIT ?",
      wp.id,
      wp.date,
      limit * 2,
    );
    for (const r of rows) {
      if (out.length >= limit) break;
      if (seen.has(String(r.id))) continue;
      seen.add(String(r.id));
      out.push(mapWallpaper(r));
    }
  }
  return out.slice(0, limit);
}

export interface CalendarCell {
  date: string;
  wallpaper: Wallpaper | null;
}

export function getCalendar(year: number, month: number): {
  cells: CalendarCell[];
  firstWeekday: number;
  days: number;
} {
  const mm = String(month).padStart(2, "0");
  const prefix = `${year}-${mm}`;
  const rows = all(
    "SELECT * FROM wallpaper WHERE status = 'PUBLISHED' AND date LIKE ? ORDER BY date ASC",
    `${prefix}%`,
  );
  const tags = tagsFor(rows.map((r) => String(r.id)));
  const byDate = new Map<string, Wallpaper>();
  for (const r of rows) {
    const d = String(r.date);
    if (!byDate.has(d)) byDate.set(d, mapWallpaper(r, tags.get(String(r.id)) ?? []));
  }
  const days = new Date(year, month, 0).getDate();
  const firstWeekday = new Date(year, month - 1, 1).getDay();
  const cells: CalendarCell[] = [];
  for (let d = 1; d <= days; d++) {
    const date = `${prefix}-${String(d).padStart(2, "0")}`;
    cells.push({ date, wallpaper: byDate.get(date) ?? null });
  }
  return { cells, firstWeekday, days };
}

export function listTags(): (TagRef & { count: number })[] {
  return all(
    `SELECT t.id, t.name, t.slug, COUNT(wt.wallpaper_id) AS count
       FROM tag t LEFT JOIN wallpaper_tag wt ON wt.tag_id = t.id
      GROUP BY t.id HAVING count > 0 ORDER BY count DESC, t.name ASC`,
  ).map((r) => ({
    id: String(r.id),
    name: String(r.name),
    slug: String(r.slug),
    count: Number(r.count || 0),
  }));
}

export function listYears(): { year: string; count: number }[] {
  return all(
    "SELECT substr(date, 1, 4) AS year, COUNT(*) AS count FROM wallpaper WHERE status = 'PUBLISHED' GROUP BY year ORDER BY year DESC",
  ).map((r) => ({ year: String(r.year), count: Number(r.count) }));
}

/* ---------------- 计数与统计 ---------------- */

export function bumpDaily(field: "views" | "downloads" | "visitors", delta = 1) {
  const d = isoDate();
  run(
    `INSERT INTO daily_stat (date, views, downloads, visitors) VALUES (?, 0, 0, 0)
     ON CONFLICT(date) DO NOTHING`,
    d,
  );
  run(`UPDATE daily_stat SET ${field} = ${field} + ? WHERE date = ?`, delta, d);
}

export function incrementView(id: string) {
  run("UPDATE wallpaper SET views = views + 1 WHERE id = ?", id);
  bumpDaily("views");
}

export function incrementDownload(id: string) {
  run("UPDATE wallpaper SET downloads = downloads + 1 WHERE id = ?", id);
  bumpDaily("downloads");
}

export function statsSummary(days = 30) {
  const rows = all("SELECT date, views, downloads, visitors FROM daily_stat");
  const map = new Map(rows.map((r) => [String(r.date), r]));

  // 补齐整段日期，缺的那天补 0，柱状图才不会虚胖
  const series: { date: string; views: number; downloads: number; visitors: number }[] = [];
  const today = new Date(`${isoDate()}T00:00:00Z`);
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today.getTime() - i * 86400000).toISOString().slice(0, 10);
    const r = map.get(d);
    series.push({
      date: d,
      views: Number(r?.views ?? 0),
      downloads: Number(r?.downloads ?? 0),
      visitors: Number(r?.visitors ?? 0),
    });
  }

  const total = series.reduce(
    (acc, r) => ({
      views: acc.views + r.views,
      downloads: acc.downloads + r.downloads,
    }),
    { views: 0, downloads: 0 },
  );
  const half = Math.floor(series.length / 2) || 1;
  const prev = series.slice(0, half).reduce((a, r) => a + r.views, 0);
  const curr = series.slice(half).reduce((a, r) => a + r.views, 0);
  const delta = prev === 0 ? (curr > 0 ? 100 : 0) : Math.round(((curr - prev) / prev) * 100);
  return { series, total, delta };
}

export function topWallpapers(limit = 10) {
  return all(
    "SELECT id, date, title, title_zh, location, views, downloads, file_480, updated_at FROM wallpaper WHERE status = 'PUBLISHED' ORDER BY views DESC LIMIT ?",
    limit,
  ).map((r) => ({
    id: String(r.id),
    date: String(r.date),
    title: String(r.title_zh || r.title || ""),
    location: r.location ?? "",
    views: Number(r.views || 0),
    downloads: Number(r.downloads || 0),
    file480: r.file_480 ?? null,
    updatedAt: r.updated_at ? String(r.updated_at) : null,
  }));
}

export function dashboardCounts() {
  const total = Number(one("SELECT COUNT(*) AS c FROM wallpaper")?.c ?? 0);
  const published = Number(
    one("SELECT COUNT(*) AS c FROM wallpaper WHERE status = 'PUBLISHED'")?.c ?? 0,
  );
  const draft = Number(one("SELECT COUNT(*) AS c FROM wallpaper WHERE status = 'DRAFT'")?.c ?? 0);
  const week = Number(
    one("SELECT COUNT(*) AS c FROM wallpaper WHERE date >= date('now', '-7 day')")?.c ?? 0,
  );
  const tags = Number(one("SELECT COUNT(*) AS c FROM tag")?.c ?? 0);
  const bytes = Number(one("SELECT COALESCE(SUM(bytes), 0) AS c FROM wallpaper")?.c ?? 0);
  const lastSync = one("SELECT * FROM sync_job ORDER BY started_at DESC LIMIT 1");
  return { total, published, draft, week, tags, bytes, lastSync };
}

/* ---------------- 日志 ---------------- */

export function audit(
  actor: Pick<CurrentUser, "id" | "name" | "email"> | null,
  action: string,
  targetType: string,
  targetId: string,
  meta?: Record<string, any>,
  ip?: string,
) {
  run(
    "INSERT INTO audit_log (id, actor_id, actor_name, action, target_type, target_id, meta, ip, created_at) VALUES (?,?,?,?,?,?,?,?,?)",
    newId("log"),
    actor?.id ?? null,
    actor ? actor.name || actor.email : "system",
    action,
    targetType,
    targetId,
    meta ? JSON.stringify(meta) : null,
    ip ?? null,
    nowIso(),
  );
}

export function listLogs(opts: { actor?: string; action?: string; page?: number }) {
  const page = Math.max(1, opts.page ?? 1);
  const limit = 30;
  const where: string[] = [];
  const params: any[] = [];
  if (opts.actor) {
    where.push("actor_name LIKE ?");
    params.push(`%${opts.actor}%`);
  }
  if (opts.action) {
    where.push("action = ?");
    params.push(opts.action);
  }
  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const total = Number(
    one(`SELECT COUNT(*) AS c FROM audit_log ${whereSql}`, ...params)?.c ?? 0,
  );
  const items = all(
    `SELECT * FROM audit_log ${whereSql} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
    ...params,
    limit,
    (page - 1) * limit,
  ).map((r) => ({
    id: String(r.id),
    actorName: String(r.actor_name || ""),
    action: String(r.action),
    targetType: String(r.target_type || ""),
    targetId: String(r.target_id || ""),
    meta: r.meta ? String(r.meta) : "",
    ip: r.ip ? String(r.ip) : "",
    createdAt: String(r.created_at),
  }));
  return { items, total, page, pages: Math.max(1, Math.ceil(total / limit)) };
}

/* ---------------- 标签写入 ---------------- */

export function slugify(name: string): string {
  const base = name
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, "-")
    .replace(/[^\p{L}\p{N}-]+/gu, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return base || `tag-${Math.random().toString(36).slice(2, 7)}`;
}

export function ensureTag(name: string): TagRef {
  const clean = name.trim();
  const exists = one("SELECT id, name, slug FROM tag WHERE name = ?", clean);
  if (exists) {
    return { id: String(exists.id), name: String(exists.name), slug: String(exists.slug) };
  }
  const id = newId("tag");
  let slug = slugify(clean);
  let i = 2;
  while (one("SELECT id FROM tag WHERE slug = ?", slug)) slug = `${slugify(clean)}-${i++}`;
  run(
    "INSERT INTO tag (id, name, slug, created_at) VALUES (?,?,?,?)",
    id,
    clean,
    slug,
    nowIso(),
  );
  return { id, name: clean, slug };
}

export function setWallpaperTags(wallpaperId: string, tagNames: string[]) {
  run("DELETE FROM wallpaper_tag WHERE wallpaper_id = ?", wallpaperId);
  const seen = new Set<string>();
  for (const name of tagNames) {
    const clean = name.trim();
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    const tag = ensureTag(clean);
    run(
      "INSERT OR IGNORE INTO wallpaper_tag (wallpaper_id, tag_id) VALUES (?,?)",
      wallpaperId,
      tag.id,
    );
  }
}
