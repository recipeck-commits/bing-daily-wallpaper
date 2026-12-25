#!/usr/bin/env node
/**
 * 一次性迁移：把壁纸的日期键从「必应 startdate」改成「enddate」。
 *
 * 原因：必应官方归档里，今天首页上挂着的那张图，startdate 是昨天、enddate 是今天。
 * 以前按 startdate 入库，导致「今天」这一格永远是空的、最新一张总显示成昨天的日期。
 *
 * 做法：所有行 date +1 天，磁盘上按日期命名的图片一起改名，保留 id / 浏览量 / 标签。
 * 文件搬迁分两步（先挪进临时目录，再挪到正式位置），避免唯一约束/同名覆盖。
 * 用 setting.date_key = enddate 作为已迁移标记，重复执行直接退出。
 *
 * 用法（容器里，工作目录 /app）：
 *   node scripts/migrate-enddate.mjs --dry
 *   node scripts/migrate-enddate.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire("/");
const { DatabaseSync } = require("node:sqlite");

const ROOT = process.cwd();
const DATA_DIR =
  (process.env.WALLPAPER_DATA_DIR || path.join(ROOT, "data"))
    .trim()
    .replace(/^"(.*)"$/, "$1")
    .trim() || path.join(ROOT, "data");
const DB_FILE = path.join(DATA_DIR, "app.db");
const TMP_DIR = path.join(DATA_DIR, ".migrate-tmp");
const DRY = process.argv.includes("--dry");

function shiftDate(date, delta) {
  const m = String(date || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return date;
  const t = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) + delta * 86400000;
  return new Date(t).toISOString().slice(0, 10);
}

const db = new DatabaseSync(DB_FILE);
db.exec("PRAGMA busy_timeout = 8000;");
db.exec(fs.readFileSync(path.join(ROOT, "db", "schema.sql"), "utf8"));

const flag = db.prepare("SELECT value FROM setting WHERE key = 'date_key'").get();
if (flag && flag.value === "enddate") {
  console.log("已经是 enddate 口径，无需迁移。");
  process.exit(0);
}

const rows = db.prepare("SELECT * FROM wallpaper ORDER BY date DESC, mkt DESC").all();
console.log(`共 ${rows.length} 行，${DRY ? "演练" : "开始迁移"}…`);

/** 计算每行的目标日期、目标文件路径、需要搬迁的文件对 */
const plan = [];
const missing = [];
for (const r of rows) {
  const nd = shiftDate(String(r.date), 1);
  if (nd === r.date) continue;
  const [y, m] = nd.split("-");
  const moves = [];
  const files = {};

  for (const key of ["file_1920", "file_1280", "file_480"]) {
    const cur = r[key] ? String(r[key]).replace(/\\/g, "/") : null;
    if (!cur) {
      files[key] = null;
      continue;
    }
    const base = path.basename(cur);
    const tail = base.slice(`${r.date}-${r.mkt}-`.length);
    const next = `images/${y}/${m}/${nd}-${r.mkt}-${tail}`;
    if (!fs.existsSync(path.join(DATA_DIR, cur))) missing.push(cur);
    moves.push([cur, next]);
    files[key] = next;
  }

  let orig = r.file_orig ? String(r.file_orig).replace(/\\/g, "/") : null;
  if (orig) {
    const ext = path.extname(orig) || ".jpg";
    const next = `originals/${y}/${nd}-${r.mkt}${ext}`;
    if (!fs.existsSync(path.join(DATA_DIR, orig))) missing.push(orig);
    moves.push([orig, next]);
    orig = next;
  }

  plan.push({ id: r.id, date: String(r.date), nd, mkt: r.mkt, title: r.title_zh || "", files, orig, moves });
}

if (missing.length) {
  console.error(`有 ${missing.length} 个源文件缺失，先停下来看看：`);
  for (const s of missing.slice(0, 10)) console.error("  -", s);
  process.exit(1);
}

for (const p of plan) console.log(`  ${p.date} → ${p.nd}  ${p.mkt}  ${p.title}`);

if (DRY) {
  console.log(`\n演练完成：将改 ${plan.length} 行、搬迁 ${plan.reduce((n, p) => n + p.moves.length, 0)} 个文件。`);
  process.exit(0);
}

/** 第一步：全部挪进临时目录（一定不重名） */
fs.rmSync(TMP_DIR, { recursive: true, force: true });
fs.mkdirSync(TMP_DIR, { recursive: true });
const staged = [];
for (const p of plan) {
  for (const [from, to] of p.moves) {
    const stage = path.join(TMP_DIR, String(staged.length));
    fs.renameSync(path.join(DATA_DIR, from), stage);
    staged.push([stage, to]);
  }
}

/** 第二步：从临时目录落到正式位置 */
let renamed = 0;
try {
  for (const [stage, to] of staged) {
    const abs = path.join(DATA_DIR, to);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.renameSync(stage, abs);
    renamed++;
  }
} catch (e) {
  console.error("文件搬迁失败：", e);
  process.exit(1);
}

/** 第三步：数据库一次事务改完 */
try {
  db.exec("BEGIN");
  const upd = db.prepare(
    "UPDATE wallpaper SET date = ?, file_1920 = ?, file_1280 = ?, file_480 = ?, file_orig = ?, updated_at = ? WHERE id = ?",
  );
  const ts = new Date().toISOString();
  for (const p of plan) {
    upd.run(p.nd, p.files.file_1920, p.files.file_1280, p.files.file_480, p.orig, ts, p.id);
  }
  db.prepare(
    "INSERT INTO setting (key, value) VALUES ('date_key', 'enddate') ON CONFLICT(key) DO UPDATE SET value = 'enddate'",
  ).run();
  db.exec("COMMIT");
} catch (e) {
  db.exec("ROLLBACK");
  console.error("数据库更新失败，已回滚（文件已改名，需人工核对）：", e);
  process.exit(1);
}

fs.rmSync(TMP_DIR, { recursive: true, force: true });
console.log(`\n完成：改日期 ${plan.length} 行，搬迁 ${renamed} 个文件。`);
