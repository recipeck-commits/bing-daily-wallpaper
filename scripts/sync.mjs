#!/usr/bin/env node
/**
 * 必应壁纸同步：抓取归档 → 下载 UHD → 生成多档 WebP + LQIP + 调色板 → 入库
 *
 * 用法：
 *   node scripts/sync.mjs                        # 按设置里的地区，抓最近 8 天
 *   node scripts/sync.mjs --mkts zh-CN,en-US     # 指定地区
 *   node scripts/sync.mjs --days 16              # 往前多抓几页
 *   node scripts/sync.mjs --from 2026-11-01 --to 2026-12-24   # 历史补抓
 *   node scripts/sync.mjs --force                # 已存在的也重新下载
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { fetchBuffer, listArchive, listArchiveRange, normalizeDate, parseCopyright, dateFromStart, processImage, shiftDate } from "./lib/imaging.mjs";

const require = createRequire(import.meta.url);
const { DatabaseSync } = require("node:sqlite");

const ROOT = process.cwd();
const DATA_DIR =
  (process.env.WALLPAPER_DATA_DIR || path.join(ROOT, "data"))
    .trim()
    .replace(/^"(.*)"$/, "$1")
    .trim() || path.join(ROOT, "data");
const IMG_DIR = path.join(DATA_DIR, "images");
const ORIG_DIR = path.join(DATA_DIR, "originals");
const DB_FILE = path.join(DATA_DIR, "app.db");

/* ---------------- 参数 ---------------- */
const argv = process.argv.slice(2);
function arg(name, fallback = "") {
  const i = argv.indexOf(`--${name}`);
  if (i >= 0 && argv[i + 1] && !argv[i + 1].startsWith("--")) return argv[i + 1];
  return fallback;
}
const hasFlag = (n) => argv.includes(`--${n}`);

const FORCE = hasFlag("force");
const DAYS = Number(arg("days", "8")) || 8;
const FROM = arg("from");
const TO = arg("to");
const QUIET = hasFlag("quiet");

/* ---------------- 基础设施 ---------------- */
fs.mkdirSync(IMG_DIR, { recursive: true });
fs.mkdirSync(ORIG_DIR, { recursive: true });

const db = new DatabaseSync(DB_FILE);
db.exec("PRAGMA journal_mode = WAL;");
db.exec("PRAGMA busy_timeout = 8000;");
db.exec(fs.readFileSync(path.join(ROOT, "db", "schema.sql"), "utf8"));
try {
  db.exec("ALTER TABLE sync_job ADD COLUMN range TEXT");
} catch {
  /* 已经有了 */
}

const nowIso = () => new Date().toISOString();
const uid = (p) => `${p}_${crypto.randomUUID().replace(/-/g, "").slice(0, 22)}`;
const log = (...a) => QUIET || console.log(...a);

function settings() {
  const rows = db.prepare("SELECT key, value FROM setting").all();
  const o = {};
  for (const r of rows) o[r.key] = r.value;
  return o;
}
const S = settings();
const MKTS = (arg("mkts", S.sync_mkts || "zh-CN") || "zh-CN")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);
const RETENTION = arg("retention", S.sync_retention || "all");

/* ---------------- 同步任务记录 ---------------- */
const jobId = uid("sync");
const JOB_RANGE = FROM ? `${FROM}~${TO || "今天"}` : null;
db.prepare(
  'INSERT INTO sync_job (id, started_at, status, mkt, added, skipped, "range") VALUES (?,?,?,?,0,0,?)',
).run(jobId, nowIso(), "RUNNING", MKTS.join(","), JOB_RANGE);

let added = 0;
let skipped = 0;
const failures = [];

/* ---------------- 入库 ---------------- */
const upsert = db.prepare(`
  INSERT INTO wallpaper (id, date, mkt, title, title_zh, location, country, description,
    copyright, copyright_url, urlbase, file_orig, file_1920, file_1280, file_480, lqip,
    width, height, bytes, dominant, palette, status, featured, views, downloads, source,
    created_at, updated_at)
  VALUES (?,?,?,?,?,?,?,NULL,?,?,?,?,?,?,?,?,?,?,?,?,?,'PUBLISHED',0,0,0,'bing',?,?)
  ON CONFLICT(date, mkt) DO UPDATE SET
    title = excluded.title, title_zh = excluded.title_zh, location = excluded.location,
    country = excluded.country, copyright = excluded.copyright, copyright_url = excluded.copyright_url,
    urlbase = excluded.urlbase, file_orig = excluded.file_orig, file_1920 = excluded.file_1920,
    file_1280 = excluded.file_1280, file_480 = excluded.file_480, lqip = excluded.lqip,
    width = excluded.width, height = excluded.height, bytes = excluded.bytes,
    dominant = excluded.dominant, palette = excluded.palette, updated_at = excluded.updated_at
`);

function existing(date, mkt) {
  return db.prepare("SELECT * FROM wallpaper WHERE date = ? AND mkt = ?").get(date, mkt);
}

function ensureTag(name) {
  const clean = String(name || "").trim();
  if (!clean) return null;
  const hit = db.prepare("SELECT id FROM tag WHERE name = ?").get(clean);
  if (hit) return hit.id;
  const id = uid("tag");
  const slug =
    clean
      .toLowerCase()
      .replace(/[\s_]+/g, "-")
      .replace(/[^\p{L}\p{N}-]+/gu, "")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "") || `tag-${Math.random().toString(36).slice(2, 7)}`;
  let finalSlug = slug;
  let i = 2;
  while (db.prepare("SELECT id FROM tag WHERE slug = ?").get(finalSlug)) {
    finalSlug = `${slug}-${i++}`;
  }
  db.prepare("INSERT INTO tag (id, name, slug, created_at) VALUES (?,?,?,?)").run(
    id,
    clean,
    finalSlug,
    nowIso(),
  );
  return id;
}

function attachTag(wallpaperId, name) {
  const tagId = ensureTag(name);
  if (!tagId) return;
  db.prepare(
    "INSERT OR IGNORE INTO wallpaper_tag (wallpaper_id, tag_id) VALUES (?,?)",
  ).run(wallpaperId, tagId);
}

/* ---------------- 主流程 ---------------- */

/** 统一两种来源：必应官方归档（startdate/enddate + urlbase）/ 历史归档（直接给好直链 + date） */
function dateOf(img) {
  // 历史归档：datetime 就是「这一天挂的是这张图」
  const d = normalizeDate(img?.date);
  if (d) return d;
  // 必应官方：用 enddate（这张图覆盖到的日期，也就是今天该挂哪张），缺失时退回 startdate+1
  const end = dateFromStart(img?.enddate);
  if (end) return end;
  const start = dateFromStart(img?.startdate);
  return start ? shiftDate(start, 1) : null;
}

function candidatesOf(img) {
  if (Array.isArray(img?.srcs) && img.srcs.length) return img.srcs.filter(Boolean);
  const ub = img?.urlbase;
  if (!ub) return [];
  return [
    `https://www.bing.com${ub}_UHD.jpg`,
    `https://www.bing.com${ub}_1920x1200.jpg`,
    `https://www.bing.com${ub}_1920x1080.jpg`,
    `https://www.bing.com${img.url}`,
  ];
}

async function handleImage(img, mkt) {
  const date = dateOf(img);
  if (!date) return;
  if (FROM && date < FROM) return;
  if (TO && date > TO) return;

  const prev = existing(date, mkt);
  if (prev && !FORCE) {
    const ok =
      prev.file_1920 &&
      fs.existsSync(path.join(DATA_DIR, prev.file_1920)) &&
      prev.file_480 &&
      fs.existsSync(path.join(DATA_DIR, prev.file_480));
    if (ok) {
      skipped++;
      return;
    }
  }

  const urlbase = img.urlbase || null;
  const candidates = candidatesOf(img);

  let buffer = null;
  let lastErr = null;
  for (const u of candidates) {
    try {
      buffer = await fetchBuffer(u);
      if (buffer && buffer.length > 20000) break;
    } catch (e) {
      lastErr = e;
      buffer = null;
    }
  }
  if (!buffer) {
    failures.push(`${date} ${mkt}: 下载失败 ${lastErr?.message ?? ""}`);
    return;
  }

  const meta = await processImage({ buffer, date, mkt, dataDir: DATA_DIR, retention: RETENTION });
  const parsed = parseCopyright(img.copyright, mkt);
  // 中文地区拿不到标题时，用归档给的中文标题兜底
  if (!parsed.title && !parsed.titleZh && img.title) parsed.titleZh = String(img.title);
  const id = prev?.id || uid("wp");
  const ts = nowIso();

  upsert.run(
    id,
    date,
    mkt,
    parsed.title,
    parsed.titleZh,
    parsed.location,
    parsed.country,
    parsed.copyright,
    img.copyrightlink || null,
    urlbase,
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
    ts,
    ts,
  );

  if (parsed.country) attachTag(id, parsed.country);
  if (!prev) added++;
  log(`✓ ${date} ${mkt}  ${meta.width}×${meta.height}  ${parsed.location ?? ""}`);
}

/** 下载/切图是 IO 密集型，并发 3 张，入库仍是单进程串行 */
async function withPool(items, size, fn) {
  const queue = [...items];
  const n = Math.max(1, Math.min(size, queue.length));
  await Promise.all(
    Array.from({ length: n }, async () => {
      for (;;) {
        const item = queue.shift();
        if (item === undefined) return;
        await fn(item);
      }
    }),
  );
}

async function processList(list, mkt, label) {
  if (!list.length) {
    failures.push(`${mkt} ${label}: 归档里没有这个区间的图`);
    return;
  }
  await withPool(list, 3, async (img) => {
    try {
      await handleImage(img, mkt);
    } catch (e) {
      failures.push(`${img?.date ?? img?.startdate} ${mkt}: ${e.message}`);
    }
  });
}

async function run() {
  if (FROM) {
    // 历史补抓：必应官方归档只到 15 天，更早的走第三方归档
    for (const mkt of MKTS) {
      const label = `${FROM} ~ ${TO || "今天"}`;
      log(`— 地区 ${mkt}，补抓历史 ${label}`);
      let list = [];
      try {
        list = await listArchiveRange(mkt, FROM, TO || "");
      } catch (e) {
        failures.push(`${mkt} 历史归档抓取失败: ${e.message}`);
      }
      if (list.length) log(`  归档命中 ${list.length} 天，开始下载`);
      await processList(list, mkt, label);
    }
  } else {
    const want = Math.min(DAYS, 15);
    for (const mkt of MKTS) {
      log(`— 地区 ${mkt}，抓取最近 ${want} 天`);
      let images = [];
      try {
        images = await listArchive(mkt, want);
      } catch (e) {
        failures.push(`${mkt} 归档抓取失败: ${e.message}`);
      }
      const uniq = new Map();
      for (const img of images) {
        const d = dateOf(img);
        if (d && !uniq.has(d)) uniq.set(d, img);
      }
      const list = [...uniq.values()].slice(0, want);
      await processList(list, mkt, `最近 ${want} 天`);
    }
  }

  const status = failures.length && added === 0 ? "FAILED" : "DONE";
  db.prepare(
    "UPDATE sync_job SET finished_at = ?, status = ?, added = ?, skipped = ?, error = ? WHERE id = ?",
  ).run(nowIso(), status, added, skipped, failures.slice(0, 8).join(" | ") || null, jobId);

  const total = db.prepare("SELECT COUNT(*) AS c FROM wallpaper").get().c;
  log(
    `\n同步完成：新增 ${added}，跳过 ${skipped}${failures.length ? `，失败 ${failures.length}` : ""}。库里共 ${total} 张。`,
  );
  if (failures.length) log("失败明细：\n - " + failures.slice(0, 10).join("\n - "));

  if (process.send) process.send({ ok: status !== "FAILED", added, skipped, status });
}

run()
  .then(() => process.exit(0))
  .catch((e) => {
    try {
      db.prepare(
        "UPDATE sync_job SET finished_at = ?, status = 'FAILED', error = ? WHERE id = ?",
      ).run(nowIso(), String(e?.message || e), jobId);
    } catch {}
    console.error("同步异常：", e);
    process.exit(1);
  });
