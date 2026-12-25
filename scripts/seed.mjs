#!/usr/bin/env node
/**
 * 初始化管理员账号 / 重置密码
 *   node scripts/seed.mjs                       # 无账号时创建 OWNER，打印初始密码
 *   node scripts/seed.mjs --email me@x.com --password xxx
 *   node scripts/seed.mjs --reset me@x.com      # 重置为随机密码
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { DatabaseSync } = require("node:sqlite");

const ROOT = process.cwd();
const DATA_DIR =
  (process.env.WALLPAPER_DATA_DIR || path.join(ROOT, "data"))
    .trim()
    .replace(/^"(.*)"$/, "$1")
    .trim() || path.join(ROOT, "data");
fs.mkdirSync(DATA_DIR, { recursive: true });
const db = new DatabaseSync(path.join(DATA_DIR, "app.db"));
db.exec("PRAGMA journal_mode = WAL;");
db.exec(fs.readFileSync(path.join(ROOT, "db", "schema.sql"), "utf8"));

const argv = process.argv.slice(2);
const get = (n, d = "") => {
  const i = argv.indexOf(`--${n}`);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : d;
};

function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const key = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$16384$8$1$${salt.toString("base64url")}$${key.toString("base64url")}`;
}

function randomPassword(len = 14) {
  const alphabet = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  const buf = crypto.randomBytes(len);
  for (let i = 0; i < len; i++) out += alphabet[buf[i] % alphabet.length];
  return out;
}

const now = new Date().toISOString();
const email = get("email", "admin@local");
const password = get("password", "");
const resetEmail = get("reset", "");

if (resetEmail) {
  const pwd = password || randomPassword();
  const row = db.prepare("SELECT id FROM admin_user WHERE email = ?").get(resetEmail);
  if (!row) {
    console.error(`没有这个账号：${resetEmail}`);
    process.exit(1);
  }
  db.prepare(
    "UPDATE admin_user SET password_hash = ?, token_version = token_version + 1 WHERE email = ?",
  ).run(hashPassword(pwd), resetEmail);
  console.log(`已重置 ${resetEmail} 的密码：${pwd}`);
  process.exit(0);
}

const count = db.prepare("SELECT COUNT(*) AS c FROM admin_user").get().c;
if (count > 0) {
  console.log("已存在管理员账号，跳过创建。如需重置密码：node scripts/seed.mjs --reset <email>");
  process.exit(0);
}

const pwd = password || randomPassword();
const id = `usr_${crypto.randomUUID().replace(/-/g, "").slice(0, 22)}`;
db.prepare(
  "INSERT INTO admin_user (id, email, name, password_hash, role, active, token_version, created_at) VALUES (?,?,?,?,?,1,1,?)",
).run(id, email, "站长", hashPassword(pwd), "OWNER", now);

const credentialFile = path.join(DATA_DIR, "initial-credentials.txt");
fs.writeFileSync(
  credentialFile,
  `后台地址： http://localhost:3000/admin\n账号： ${email}\n初始密码： ${pwd}\n创建时间： ${now}\n\n登录后请立即在「站点设置 → 账号」里修改密码。\n`,
  "utf8",
);

console.log("已创建 OWNER 账号");
console.log(`  账号：${email}`);
console.log(`  密码：${pwd}`);
console.log(`  已写入 ${credentialFile}`);
