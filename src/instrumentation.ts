/**
 * 每日自动同步调度。
 * Next 启动时注册一次，之后每 60 秒检查一次「今天该跑了吗」，
 * 判断依据全在数据库里（setting + sync_job），所以重启不会重复抓。
 *
 * 注意时区：sync_job.started_at 存的是 UTC ISO 串，而 sync_hour 是「东八区的几点」。
 * 以前直接拿 UTC 串和「CST 当天 00:00」比较，导致 00:00–08:00 之间永远判定为「今天没跑过」，
 * 于是每 10 分钟重复跑一次。这里一律把时间换成东八区的日期再比。
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const g = globalThis as any;
  if (g.__bwScheduler) return;
  g.__bwScheduler = true;

  const { getSettings } = await import("./lib/settings");
  const { all, one } = await import("./lib/db");
  const { spawn } = await import("node:child_process");
  const path = await import("node:path");

  const CST_OFFSET_MS = 8 * 3600 * 1000;
  /** 把任意 ISO 时间换算成东八区的日期（YYYY-MM-DD） */
  const cstDay = (iso: string) => {
    const t = Date.parse(iso);
    if (!Number.isFinite(t)) return "";
    return new Date(t + CST_OFFSET_MS).toISOString().slice(0, 10);
  };

  const tick = () => {
    try {
      const s = getSettings();
      if (s.sync_enabled !== "1") return;

      const now = new Date(Date.now() + CST_OFFSET_MS);
      const today = now.toISOString().slice(0, 10);
      const hour = now.getUTCHours();
      const rawHour = String(s.sync_hour ?? "").trim();
      const target = rawHour === "" ? 7 : Math.min(23, Math.max(0, Number(rawHour) || 0));
      if (hour < target) return;

      const todays = all(
        "SELECT id, status, started_at FROM sync_job ORDER BY started_at DESC LIMIT 20",
      ).filter((j) => cstDay(String(j.started_at)) === today);

      if (todays.some((j) => String(j.status) === "RUNNING")) return;
      if (todays.some((j) => String(j.status) === "DONE")) return;
      if (todays.filter((j) => String(j.status) === "FAILED").length >= 3) return;

      const running = one("SELECT id FROM sync_job WHERE status = 'RUNNING'");
      if (running) return;

      const script = path.join(process.cwd(), "scripts", "sync.mjs");
      const child = spawn(
        process.execPath,
        [script, "--days", "8", "--mkts", s.sync_mkts || "zh-CN", "--quiet"],
        {
          cwd: process.cwd(),
          detached: true,
          stdio: "ignore",
          env: { ...process.env },
          windowsHide: true,
        },
      );
      child.unref();
      console.log(`[scheduler] ${new Date().toISOString()} 触发每日同步（今日 ${today} ${target}:00 之后）`);
    } catch (e) {
      console.error("[scheduler] 检查失败", e);
    }
  };

  // 每 60 秒看一次：后台把时间设成 HH:00，实际就会在 HH:00–HH:01 之间触发；
  // 容器重启也不会重跑（当天已有 DONE 任务就直接跳过）。
  setTimeout(tick, 5_000);
  setInterval(tick, 60 * 1000);
}
