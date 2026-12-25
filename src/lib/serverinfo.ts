import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export interface ServerInfo {
  /** 服务端此刻时间（ISO，带偏移，客户端据此推算实时时钟） */
  nowIso: string;
  /** 时区名，如 Asia/Shanghai */
  tz: string;
  /** 相对 UTC 的分钟偏移，东八区为 480 */
  offsetMin: number;
  tzLabel: string;
  /** 进程已运行秒数 */
  uptimeSec: number;
  /** 开机时长（容器视角 = 宿主机） */
  hostUptimeSec: number;
  /** 进程启动时间（ISO） */
  startedIso: string;
  node: string;
  platform: string;
  arch: string;
  pid: number;
  host: string;
  cores: number;
  load: [number, number, number];
  /** 进程常驻内存字节 */
  rss: number;
  heapUsed: number;
  /** 宿主机（容器视角）内存字节 */
  memTotal: number;
  memFree: number;
  /** SQLite 库文件字节，取不到为 null */
  dbBytes: number | null;
}

function tzLabelOf(tz: string, offsetMin: number) {
  const sign = offsetMin >= 0 ? "+" : "-";
  const abs = Math.abs(offsetMin);
  const hh = String(Math.floor(abs / 60)).padStart(2, "0");
  const mm = String(abs % 60).padStart(2, "0");
  const short = tz === "Asia/Shanghai" ? "CST 北京时间" : tz;
  return `${short} · UTC${sign}${hh}:${mm}`;
}

function localIso(d: Date) {
  const pad = (n: number, w = 2) => String(Math.abs(n)).padStart(w, "0");
  const off = -d.getTimezoneOffset();
  const sign = off >= 0 ? "+" : "-";
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` +
    `T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}` +
    `.${pad(d.getMilliseconds(), 3)}${sign}${pad(Math.floor(Math.abs(off) / 60))}:${pad(Math.abs(off) % 60)}`
  );
}

export function dataDir() {
  return process.env.WALLPAPER_DATA_DIR || path.join(process.cwd(), "data");
}

export function serverInfo(): ServerInfo {
  const now = new Date();
  const upSec = Math.max(0, Math.round(process.uptime()));
  const mem = process.memoryUsage();
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  const offsetMin = -now.getTimezoneOffset();
  const load = os.loadavg();

  let dbBytes: number | null = null;
  try {
    dbBytes = fs.statSync(path.join(dataDir(), "app.db")).size;
  } catch {
    dbBytes = null;
  }

  return {
    nowIso: localIso(now),
    tz,
    offsetMin,
    tzLabel: tzLabelOf(tz, offsetMin),
    uptimeSec: upSec,
    hostUptimeSec: Math.round(os.uptime()),
    startedIso: localIso(new Date(now.getTime() - upSec * 1000)),
    node: process.version,
    platform: `${os.type()} ${os.release()}`,
    arch: process.arch,
    pid: process.pid,
    host: os.hostname(),
    cores: os.cpus().length,
    load: [load[0], load[1], load[2]],
    rss: mem.rss,
    heapUsed: mem.heapUsed,
    memTotal: os.totalmem(),
    memFree: os.freemem(),
    dbBytes,
  };
}

/** 把秒数写成「3 天 4 小时」「12 分 30 秒」这类中文短语 */
export function formatDuration(sec: number) {
  const s = Math.max(0, Math.floor(sec));
  if (s < 60) return `${s} 秒`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} 分 ${s % 60} 秒`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} 小时 ${m % 60} 分`;
  const d = Math.floor(h / 24);
  return `${d} 天 ${h % 24} 小时`;
}

/** 只取「YYYY-MM-DD HH:MM」 */
export function shortStamp(iso: string) {
  return iso.slice(0, 16).replace("T", " ");
}

/** 内存按 GB 显示，一位小数，便于一行读完 */
export function gigabytes(bytes: number) {
  const gb = bytes / 1024 ** 3;
  return `${gb >= 10 ? Math.round(gb) : gb.toFixed(1)} GB`;
}
