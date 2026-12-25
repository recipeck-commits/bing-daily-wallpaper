import { redirect } from "next/navigation";
import AdminTop from "@/components/admin/AdminTop";
import FlashBar from "@/components/admin/FlashBar";
import AutoRefresh from "@/components/admin/AutoRefresh";
import { Submit } from "@/components/admin/Submit";
import { getCurrentUser, can } from "@/lib/auth";
import { NoAccess } from "@/components/admin/RoleGate";
import { all, isoDate } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { runSync, saveSyncSettings, takeFlash } from "../../actions";

export const dynamic = "force-dynamic";

function dur(start: string, end: string | null) {
  if (!end) return "进行中";
  const ms = new Date(end).getTime() - new Date(start).getTime();
  if (!Number.isFinite(ms) || ms < 0) return "—";
  return ms < 60000 ? `${Math.round(ms / 1000)} 秒` : `${(ms / 60000).toFixed(1)} 分`;
}

export default async function SyncPage() {
  const me = await getCurrentUser();
  if (!me) redirect("/admin/login");
  if (!can(me.role, "ADMIN")) return <NoAccess need="ADMIN" role={me.role} />;

  const settings = getSettings();
  const flash = await takeFlash();
  const jobs = all("SELECT * FROM sync_job ORDER BY started_at DESC LIMIT 24");
  const running = jobs.some((j) => String(j.status) === "RUNNING");
  const lastDone = jobs.find((j) => String(j.status) !== "RUNNING");
  const today = isoDate();
  const dfltFrom = isoDate(new Date(Date.now() - 30 * 86400000));

  return (
    <>
      <AdminTop need="ADMIN" me={me?.role} title="同步中心" sub="从必应归档抓取每日壁纸，自动切图入库">
        <form action={runSync}>
          <input type="hidden" name="days" value="8" />
          <Submit variant="primary">立即同步 8 天</Submit>
        </form>
      </AdminTop>

      <div className="admpage">
        <AutoRefresh active={running} />
        <FlashBar flash={flash} />

        {running ? (
          <div className="aflash aflash--ok" style={{ background: "#f4f6fb", borderColor: "#dde3f0", color: "#33456b" }}>
            <b>正在同步…</b>
            <span style={{ marginLeft: 8 }} className="muted">
              页面每 6 秒自动刷新，完成后会显示新增数量。
            </span>
          </div>
        ) : null}

        <div className="agrid agrid--main">
          <div className="acard">
            <div className="acard__head">
              <h3>同步记录</h3>
              <span className="muted">
                {lastDone
                  ? `上次 ${String(lastDone.started_at).slice(0, 16).replace("T", " ")} · 新增 ${
                      lastDone.added
                    } 跳过 ${lastDone.skipped}`
                  : "还没有记录"}
              </span>
            </div>
            <table className="atable">
              <thead>
                <tr>
                  <th>开始时间</th>
                  <th className="tight">地区</th>
                  <th className="tight">新增</th>
                  <th className="tight">跳过</th>
                  <th className="tight">耗时</th>
                  <th className="tight">状态</th>
                </tr>
              </thead>
              <tbody>
                {jobs.length ? (
                  jobs.map((j) => (
                    <tr key={String(j.id)}>
                      <td className="mono">{String(j.started_at).slice(5, 16).replace("T", " ")}</td>
                      <td className="tight">
                        {String(j.mkt || "—")}
                        {j.range ? (
                          <div className="faint" style={{ fontSize: 11, marginTop: 2 }}>
                            {String(j.range)}
                          </div>
                        ) : null}
                      </td>
                      <td className="tight num">{Number(j.added || 0)}</td>
                      <td className="tight num faint">{Number(j.skipped || 0)}</td>
                      <td className="tight faint">{dur(String(j.started_at), j.finished_at ? String(j.finished_at) : null)}</td>
                      <td className="tight">
                        <span
                          className={`abadge ${
                            String(j.status) === "DONE"
                              ? "abadge--pub"
                              : String(j.status) === "FAILED"
                                ? "abadge--draft"
                                : "abadge--arch"
                          }`}
                          title={j.error ? String(j.error) : undefined}
                        >
                          {String(j.status)}
                        </span>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={6} className="aempty">
                      还没有同步记录。点右上角跑一次。
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="astack" style={{ gap: 16 }}>
            <form action={saveSyncSettings} className="acard">
              <div className="acard__head">
                <h3>自动同步</h3>
                <span className="muted">{settings.sync_enabled === "1" ? "已开启" : "已关闭"}</span>
              </div>
              <div className="acard__body">
                <label className="acheck" style={{ marginBottom: 14 }}>
                  <input type="checkbox" name="sync_enabled" defaultChecked={settings.sync_enabled === "1"} />
                  每天自动抓取
                </label>

                <div className="afield">
                  <label htmlFor="sync_hour">每天几点执行</label>
                  <select id="sync_hour" name="sync_hour" defaultValue={settings.sync_hour || "7"}>
                    {Array.from({ length: 24 }, (_, h) => (
                      <option key={h} value={String(h)}>
                        {String(h).padStart(2, "0")}:00
                      </option>
                    ))}
                  </select>
                </div>

                <div className="afield">
                  <label htmlFor="sync_mkts">地区（逗号分隔）</label>
                  <input
                    id="sync_mkts"
                    name="sync_mkts"
                    type="text"
                    defaultValue={settings.sync_mkts || "zh-CN"}
                    placeholder="zh-CN, en-US, ja-JP"
                  />
                  <span className="hint">zh-CN 中文、en-US 英语、ja-JP 日语、de-DE 德语…</span>
                </div>

                <div className="afield">
                  <label htmlFor="sync_retention">原图保留</label>
                  <select
                    id="sync_retention"
                    name="sync_retention"
                    defaultValue={settings.sync_retention || "all"}
                  >
                    <option value="all">保留 4K 原图（可下载 uhd）</option>
                    <option value="no-orig">不保留原图（省磁盘，只有三档 WebP）</option>
                  </select>
                </div>

                <Submit>保存设置</Submit>
              </div>
            </form>

            <div className="acard">
              <div className="acard__head">
                <h3>补抓历史</h3>
              </div>
              <div className="acard__body">
                <form action={runSync} className="astack">
                  <div className="afield">
                    <label htmlFor="from">开始日期</label>
                    <input id="from" name="from" type="date" required max={today} defaultValue={dfltFrom} />
                  </div>
                  <div className="afield">
                    <label htmlFor="to">结束日期（留空＝到今天）</label>
                    <input id="to" name="to" type="date" max={today} defaultValue={today} />
                  </div>
                  <input type="hidden" name="mkts" value={settings.sync_mkts || "zh-CN"} />
                  <label className="acheck">
                    <input type="checkbox" name="force" />
                    已存在的也重新下载
                  </label>
                  <Submit variant="default">开始补抓</Submit>
                  <span className="hint">
                    必应官方只保留最近 15 天，更早的日期会走第三方归档（api.bimg.cc，覆盖必应历年每日一图），每天取 4K 原图入库。
                    一个月大约 2–4 分钟，一年大约 15–25 分钟。
                  </span>
                </form>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
