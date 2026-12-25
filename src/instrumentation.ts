/**
 * 每日自动同步调度。
 * Next 启动时注册一次，每 10 分钟检查一次「今天该跑了吗」，
 * 判断依据全在数据库里（setting + sync_job），所以重启不会重复抓。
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

  const tick = () => {
    try {
      const s = getSettings();
      if (s.sync_enabled !== "1") return;

      // 东八区的“今天”和“现在几点”
      const now = new Date(Date.now() + 8 * 3600 * 1000);
      const today = now.toISOString().slice(0, 10);
      const hour = now.getUTCHours();
      const target = Number(s.sync_hour || 7);
      if (hour < target) return;

      const done = all(
        "SELECT id, status FROM sync_job WHERE started_at >= ? ORDER BY started_at DESC LIMIT 1",
        `${today}T00:00:00`,
      )[0];
      if (done) return;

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
      console.log(`[scheduler] ${new Date().toISOString()} 触发每日同步`);
    } catch (e) {
      console.error("[scheduler] 检查失败", e);
    }
  };

  setTimeout(tick, 20_000);
  setInterval(tick, 10 * 60 * 1000);
}
