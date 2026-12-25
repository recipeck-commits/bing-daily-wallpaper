import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

type Row = Record<string, any>;

interface Stmt {
  all(...params: any[]): Row[];
  get(...params: any[]): Row | undefined;
  run(...params: any[]): { changes: number; lastInsertRowid: number | bigint };
}

interface Conn {
  exec(sql: string): void;
  prepare(sql: string): Stmt;
  close(): void;
}

// node:sqlite 不在 Node 的 builtinModules 里，webpack 无法静态识别；
// 用 createRequire 的静态参数绕开打包器，运行时由 Node 原生解析。
const nodeRequire = createRequire("/");
const { DatabaseSync } = nodeRequire("node:sqlite") as {
  DatabaseSync: new (file: string) => Conn;
};

// 环境变量里常带行尾空格 / 引号（尤其被 .bat 的 set 语法带进来），这里统一清洗，
// 否则会生成一个形如 "data " 的怪目录，数据库和图片都写错位置。
const RAW_DATA_DIR = (process.env.WALLPAPER_DATA_DIR ?? "").trim().replace(/^"(.*)"$/, "$1").trim();

export const DATA_DIR = RAW_DATA_DIR || path.join(process.cwd(), "data");

export const IMAGES_DIR = path.join(DATA_DIR, "images");
export const ORIGINALS_DIR = path.join(DATA_DIR, "originals");

let _db: Conn | null = null;

export function db(): Conn {
  if (_db) return _db;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const conn = new DatabaseSync(path.join(DATA_DIR, "app.db"));
  conn.exec("PRAGMA journal_mode = WAL;");
  conn.exec("PRAGMA busy_timeout = 5000;");
  conn.exec("PRAGMA foreign_keys = ON;");
  const schemaPath = path.join(process.cwd(), "db", "schema.sql");
  conn.exec(fs.readFileSync(schemaPath, "utf8"));
  // 老库补列（schema.sql 里的 CREATE 只对新库生效）
  try {
    conn.exec("ALTER TABLE sync_job ADD COLUMN range TEXT");
  } catch {
    /* 已经有了 */
  }
  _db = conn;
  return conn;
}

export function all(sql: string, ...params: any[]): Row[] {
  return db().prepare(sql).all(...params);
}

export function one(sql: string, ...params: any[]): Row | null {
  const r = db().prepare(sql).get(...params);
  return r ?? null;
}

export function run(sql: string, ...params: any[]) {
  return db().prepare(sql).run(...params);
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function isoDate(d = new Date(), tzOffsetHours = 8): string {
  const t = new Date(d.getTime() + tzOffsetHours * 3600 * 1000);
  return t.toISOString().slice(0, 10);
}

export function newId(prefix = ""): string {
  const s = crypto.randomUUID().replace(/-/g, "").slice(0, 22);
  return prefix ? `${prefix}_${s}` : s;
}
