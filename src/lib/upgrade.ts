import fs from "node:fs";
import path from "node:path";
import { DATA_DIR } from "./db";

/**
 * 远程升级：Web 容器只负责「写请求 + 读状态」，
 * 真正的 git pull / 重建镜像由 sidecar（bing-upgrader）执行，见 scripts/upgrader.sh。
 */

export const UPGRADE_DIR = path.join(DATA_DIR, "upgrade");

/** 默认仓库（后台可在「版本与升级」页改） */
export const DEFAULT_GIT_REPO = "recipeck-commits/bing-daily-wallpaper";
const STATUS_FILE = path.join(UPGRADE_DIR, "status.json");
const REQUEST_FILE = path.join(UPGRADE_DIR, "request.json");
const LOG_FILE = path.join(UPGRADE_DIR, "upgrade.log");
const HEARTBEAT_FILE = path.join(UPGRADE_DIR, "heartbeat");
export const TOKEN_FILE = path.join(UPGRADE_DIR, "git-token");

export interface UpgradeStatus {
  state: "idle" | "running" | "building" | "done" | "failed" | string;
  step: string;
  message: string;
  sha: string;
  at: string;
}

function ensureDir() {
  fs.mkdirSync(UPGRADE_DIR, { recursive: true });
}

export function readStatus(): UpgradeStatus | null {
  try {
    const raw = fs.readFileSync(STATUS_FILE, "utf8");
    const j = JSON.parse(raw);
    return {
      state: String(j.state ?? "idle"),
      step: String(j.step ?? ""),
      message: String(j.message ?? ""),
      sha: String(j.sha ?? ""),
      at: String(j.at ?? ""),
    };
  } catch {
    return null;
  }
}

/** 执行器最后一次心跳距今多少秒；null = 从没心跳（sidecar 没跑起来） */
export function heartbeatAge(): number | null {
  try {
    const st = fs.statSync(HEARTBEAT_FILE);
    return Math.round((Date.now() - st.mtimeMs) / 1000);
  } catch {
    return null;
  }
}

export function readLog(lines = 40): string {
  try {
    const txt = fs.readFileSync(LOG_FILE, "utf8");
    return txt.split("\n").slice(-lines).join("\n").trim();
  } catch {
    return "";
  }
}

export function pendingRequest(): { at: string } | null {
  try {
    const j = JSON.parse(fs.readFileSync(REQUEST_FILE, "utf8"));
    return { at: String(j.at ?? "") };
  } catch {
    return null;
  }
}

/** 写升级请求（原子写），sidecar 2 秒内会取走 */
export function writeRequest(by: string, target: string) {
  ensureDir();
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  const body = JSON.stringify({ id, at: new Date().toISOString(), by, target });
  const tmp = path.join(UPGRADE_DIR, `request.${id}.tmp`);
  fs.writeFileSync(tmp, body, { mode: 0o600 });
  fs.renameSync(tmp, REQUEST_FILE);
  return id;
}

/* ---------------- GitHub 检测 ---------------- */

export interface RemoteCommit {
  sha: string;
  short: string;
  message: string;
  date: string;
  author: string;
}

export interface RemoteInfo {
  ok: boolean;
  repo: string;
  error?: string;
  head?: RemoteCommit;
  /** 比本机版本新的提交（最新在前）；null = 本机版本不在最近 N 条里，无法精确比对 */
  behind?: RemoteCommit[] | null;
  note?: string;
  /** 本次结果来自缓存（没有真正请求 GitHub） */
  cached?: boolean;
  /** 缓存时间（ISO） */
  cachedAt?: string;
}

const HEADERS_BASE = {
  accept: "application/vnd.github+json",
  "user-agent": "bing-wallpaper-upgrade",
};

export function readToken(): string {
  try {
    return fs.readFileSync(TOKEN_FILE, "utf8").trim();
  } catch {
    return "";
  }
}

export function saveToken(token: string) {
  ensureDir();
  if (!token) {
    try {
      fs.unlinkSync(TOKEN_FILE);
    } catch {
      /* 本来就没有 */
    }
    return;
  }
  fs.writeFileSync(TOKEN_FILE, token, { mode: 0o600 });
}

export async function checkRemote(repo: string, localSha: string, token = ""): Promise<RemoteInfo> {
  const slug = (repo || "").trim();
  if (!/^[\w.-]+\/[\w.-]+$/.test(slug)) {
    return { ok: false, repo: slug, error: "仓库名要写成 owner/name" };
  }
  const url = `https://api.github.com/repos/${slug}/commits?sha=main&per_page=30`;
  try {
    const res = await fetch(url, {
      headers: { ...HEADERS_BASE, ...(token ? { authorization: `Bearer ${token}` } : {}) },
      cache: "no-store",
      signal: AbortSignal.timeout(12000),
    });
    if (res.status === 404) {
      return { ok: false, repo: slug, error: "GitHub 上找不到这个仓库（私有库需要填令牌）" };
    }
    if (res.status === 403) {
      return {
        ok: false,
        repo: slug,
        error:
          "GitHub 返回 403。匿名访问每小时只有 60 次额度，刚才刷太勤了；等几分钟、或在右下角填一个只读令牌即可解除限制",
      };
    }
    if (!res.ok) {
      return { ok: false, repo: slug, error: `GitHub 返回 ${res.status}` };
    }
    const list = (await res.json()) as any[];
    if (!Array.isArray(list) || list.length === 0) {
      return { ok: false, repo: slug, error: "仓库 main 分支还没有提交" };
    }
    const commits: RemoteCommit[] = list.map((c) => ({
      sha: String(c.sha ?? ""),
      short: String(c.sha ?? "").slice(0, 7),
      message: String(c.commit?.message ?? "").split("\n")[0].slice(0, 120),
      date: String(c.commit?.committer?.date ?? ""),
      author: String(c.commit?.author?.name ?? c.author?.login ?? ""),
    }));

    const local = (localSha || "").trim();
    if (!local || local === "unknown") {
      return {
        ok: true,
        repo: slug,
        head: commits[0],
        behind: null,
        note: "当前镜像是用老流程构建的，没有写入版本号；点一次升级后就能精确比对了",
      };
    }
    const idx = commits.findIndex((c) => c.sha.startsWith(local));
    if (idx < 0) {
      return {
        ok: true,
        repo: slug,
        head: commits[0],
        behind: null,
        note: `当前版本 ${local} 不在最近 30 个提交里（落后较多，或者是本地未推送的构建）`,
      };
    }
    return { ok: true, repo: slug, head: commits[0], behind: commits.slice(0, idx) };
  } catch (e: any) {
    const timeout = e?.name === "TimeoutError" || e?.name === "AbortError";
    return {
      ok: false,
      repo: slug,
      error: timeout ? "连不上 GitHub（12 秒超时），稍后再试" : `请求失败：${e?.message ?? e}`,
    };
  }
}

/* ---------------- 带缓存的外层封装 ---------------- */

// 升级页在构建期间每 5 秒自刷新一次，如果每次都打 GitHub API，匿名 60 次/小时一刷就没了。
// 这里在进程内缓存成功结果 3 分钟；失败不缓存（限流恢复后能立刻好）。
let cache: { at: number; key: string; info: RemoteInfo } | null = null;

export async function checkRemoteCached(
  repo: string,
  localSha: string,
  token = "",
  ttlSec = 180,
  fresh = false,
): Promise<RemoteInfo> {
  const key = `${repo}|${localSha}|${token ? "t" : "a"}`;
  if (!fresh && cache && cache.key === key && Date.now() - cache.at < ttlSec * 1000) {
    return { ...cache.info, cached: true, cachedAt: new Date(cache.at).toISOString() };
  }
  const info = await checkRemote(repo, localSha, token);
  if (info.ok) cache = { at: Date.now(), key, info };
  return info;
}
