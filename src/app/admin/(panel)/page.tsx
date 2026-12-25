import Link from "next/link";
import AdminTop from "@/components/admin/AdminTop";
import ServerClock from "@/components/admin/ServerClock";
import { getCurrentUser } from "@/lib/auth";
import { Submit } from "@/components/admin/Submit";
import { dashboardCounts, getToday, listLogs, statsSummary } from "@/lib/queries";
import { getSettings } from "@/lib/settings";
import { media } from "@/lib/media";
import { formatBytes } from "@/lib/color";
import { formatDuration, gigabytes, serverInfo } from "@/lib/serverinfo";
import { one } from "@/lib/db";
import { runSync } from "../actions";

export const dynamic = "force-dynamic";

function relTime(iso: string) {
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return "—";
  const diff = Date.now() - t;
  const min = Math.round(diff / 60000);
  if (min < 1) return "刚刚";
  if (min < 60) return `${min} 分钟前`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} 小时前`;
  return `${Math.round(h / 24)} 天前`;
}

export default async function DashboardPage() {
  const me = await getCurrentUser();
  const c = dashboardCounts();
  const s = statsSummary(14);
  const today = getToday();
  const logs = listLogs({ page: 1 }).items.slice(0, 6);
  const settings = getSettings();
  const lastJob = c.lastSync as any;
  const pendingDrafts = Number(
    one("SELECT COUNT(*) AS c FROM wallpaper WHERE status = 'DRAFT'")?.c ?? 0,
  );
  const info = serverInfo();
  const max = Math.max(1, ...s.series.map((r: any) => Number(r.views) || 0));

  return (
    <>
      <AdminTop need="EDITOR" me={me?.role} title="概览" sub={settings.site_subtitle}>
        <Link href="/admin/wallpapers/new" className="abtn">
          上传新图
        </Link>
        <form action={runSync}>
          <input type="hidden" name="days" value="8" />
          <Submit variant="primary">立即同步必应</Submit>
        </form>
      </AdminTop>

      <div className="admpage">
        <div className="agrid agrid--4">
          <div className="acard astat">
            <div className="astat__k">壁纸总数</div>
            <div className="astat__v">{c.total}</div>
            <div className="astat__sub">
              已发布 {c.published} · 草稿 {c.draft} · 磁盘 {formatBytes(c.bytes)}
            </div>
          </div>
          <div className="acard astat">
            <div className="astat__k">近 7 天新增</div>
            <div className="astat__v">{c.week}</div>
            <div className="astat__sub">
              {lastJob
                ? `上次同步 ${relTime(String(lastJob.started_at))} · 新增 ${
                    Number(lastJob.added) || 0
                  }`
                : "还没同步过"}
            </div>
          </div>
          <div className="acard astat">
            <div className="astat__k">14 天浏览</div>
            <div className="astat__v">{s.total.views}</div>
            <div className="astat__sub">
              {s.delta === 0 ? "与上一周期持平" : `${s.delta > 0 ? "↑" : "↓"} ${Math.abs(s.delta)}% 环比`}
            </div>
          </div>
          <div className="acard astat">
            <div className="astat__k">14 天下载</div>
            <div className="astat__v">{s.total.downloads}</div>
            <div className="astat__sub">
              {pendingDrafts > 0 ? (
                <Link href="/admin/wallpapers?status=DRAFT" style={{ color: "var(--a-warn)" }}>
                  {pendingDrafts} 张草稿待发布
                </Link>
              ) : (
                "没有待发布的草稿"
              )}
            </div>
          </div>
        </div>

        <div className="acard srv" style={{ marginTop: 16 }}>
          <div className="acard__head">
            <h3>服务器状态</h3>
            <span className="muted">
              {info.host} · PID {info.pid} · {info.tzLabel}
            </span>
          </div>
          <div className="acard__body srv__body">
            <ServerClock iso={info.nowIso} tz={info.tz} offsetMin={info.offsetMin} />
            <div className="srv__grid">
              <div>
                <span>进程已运行</span>
                <b>{formatDuration(info.uptimeSec)}</b>
              </div>
              <div>
                <span>主机已运行</span>
                <b>{formatDuration(info.hostUptimeSec)}</b>
              </div>
              <div>
                <span>系统负载（{info.cores} 核）</span>
                <b className="mono">{info.load.map((n) => n.toFixed(2)).join(" / ")}</b>
              </div>
              <div>
                <span>进程内存</span>
                <b className="mono">
                  {formatBytes(info.rss)}
                  <i className="srv__unit">堆 {formatBytes(info.heapUsed)}</i>
                </b>
              </div>
              <div>
                <span>宿主机内存</span>
                <b className="mono">
                  {gigabytes(info.memTotal - info.memFree)} / {gigabytes(info.memTotal)}
                </b>
              </div>
              <div>
                <span>运行环境</span>
                <b title={`${info.platform} ${info.arch}`}>
                  Node {info.node.replace(/^v/, "")}
                  <i className="srv__unit">
                    {info.platform.split(" ")[0]} {info.arch}
                  </i>
                </b>
              </div>
              <div>
                <span>数据库</span>
                <b className="mono">{info.dbBytes == null ? "—" : formatBytes(info.dbBytes)}</b>
              </div>
              <div>
                <span>服务状态</span>
                <b className="srv__ok">正常响应</b>
              </div>
            </div>
          </div>
        </div>

        <div className="agrid agrid--main" style={{ marginTop: 16 }}>
          <div className="acard">
            <div className="acard__head">
              <h3>最近 14 天访问</h3>
              <span className="muted">按天 · 柱高为浏览</span>
            </div>
            <div className="acard__body">
              {s.series.length ? (
                <>
                  <div className="achart">
                    {s.series.map((r: any) => (
                      <i
                        key={r.date}
                        style={{ height: `${Math.max(3, (Number(r.views) / max) * 100)}%` }}
                        title={`${r.date} · 浏览 ${r.views} · 下载 ${r.downloads}`}
                      />
                    ))}
                  </div>
                  <div className="achart__legend">
                    <span>{s.series[0]?.date}</span>
                    <span>{s.series[s.series.length - 1]?.date}</span>
                  </div>
                </>
              ) : (
                <div className="aempty">还没有访问数据。前台有人打开后这里开始累积。</div>
              )}
            </div>
          </div>

          <div className="acard">
            <div className="acard__head">
              <h3>今日一张</h3>
              <span className="muted">{today?.date ?? "空缺"}</span>
            </div>
            <div className="acard__body" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {today ? (
                <>
                  <Link
                    href={`/admin/wallpapers/${today.id}`}
                    style={{ display: "block", borderRadius: 8, overflow: "hidden", border: "1px solid var(--a-line)" }}
                  >
                    <img
                      src={media(today.file1280 || today.file1920 || today.file480, today.updatedAt)}
                      alt={today.title || ""}
                      style={{ width: "100%", display: "block", aspectRatio: "16/9", objectFit: "cover" }}
                    />
                  </Link>
                  <div className="acell-title">
                    <b style={{ maxWidth: "none" }}>{today.titleZh || today.title || "未命名"}</b>
                    <span>
                      {[today.location, today.country].filter(Boolean).join(" · ") || "未知地点"}
                    </span>
                  </div>
                  <div className="astack--row">
                    <Link href={`/admin/wallpapers/${today.id}`} className="abtn abtn--sm">
                      编辑
                    </Link>
                    <Link href={`/w/${today.date}`} target="_blank" className="abtn abtn--sm">
                      看前台 ↗
                    </Link>
                  </div>
                </>
              ) : (
                <div className="aempty">今天还没有壁纸，点右上角同步一次。</div>
              )}
            </div>
          </div>
        </div>

        <div className="acard" style={{ marginTop: 16 }}>
          <div className="acard__head">
            <h3>最近操作</h3>
            <Link href="/admin/logs" className="muted">
              全部日志 →
            </Link>
          </div>
          <table className="atable">
            <tbody>
              {logs.length ? (
                logs.map((l) => (
                  <tr key={l.id}>
                    <td className="tight mono faint">{l.createdAt.slice(5, 16).replace("T", " ")}</td>
                    <td style={{ width: 120 }}>{l.actorName}</td>
                    <td>
                      <span className="alog">
                        <code>{l.action}</code>
                      </span>
                    </td>
                    <td className="faint">{l.targetType}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td className="aempty">还没有操作记录。</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
