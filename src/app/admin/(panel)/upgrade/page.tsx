import { redirect } from "next/navigation";
import AdminTop from "@/components/admin/AdminTop";
import FlashBar from "@/components/admin/FlashBar";
import AutoRefresh from "@/components/admin/AutoRefresh";
import { Submit } from "@/components/admin/Submit";
import { getCurrentUser, can } from "@/lib/auth";
import { NoAccess } from "@/components/admin/RoleGate";
import { getSettings } from "@/lib/settings";
import { appVersion } from "@/lib/version";
import { DEFAULT_GIT_REPO, checkRemoteCached, heartbeatAge, pendingRequest, readLog, readStatus, readToken } from "@/lib/upgrade";
import { requestUpgrade, saveUpgradeSettings, takeFlash } from "../../actions";

export const dynamic = "force-dynamic";

const STATE_CN: Record<string, { text: string; cls: string }> = {
  idle: { text: "空闲", cls: "abadge abadge--draft" },
  running: { text: "拉取代码", cls: "abadge abadge--arch" },
  building: { text: "构建镜像", cls: "abadge abadge--arch" },
  done: { text: "已完成", cls: "abadge abadge--pub" },
  failed: { text: "失败", cls: "abadge abadge--draft" },
};

function ago(iso: string) {
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return iso || "—";
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 60) return `${s} 秒前`;
  if (s < 3600) return `${Math.round(s / 60)} 分钟前`;
  if (s < 86400) return `${Math.round(s / 3600)} 小时前`;
  return `${Math.round(s / 86400)} 天前`;
}

/** GitHub 的时间是 UTC，折成东八区再显示 */
function cst(iso?: string, len = 16) {
  const t = new Date(iso ?? "").getTime();
  if (!Number.isFinite(t)) return "—";
  return new Date(t + 8 * 3600 * 1000).toISOString().replace("T", " ").slice(0, len);
}

export default async function UpgradePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const me = await getCurrentUser();
  if (!me) redirect("/admin/login");
  if (!can(me.role, "OWNER")) return <NoAccess need="OWNER" role={me.role} />;

  const sp = await searchParams;
  const fresh = sp.fresh === "1";
  const settings = getSettings();
  const repo = settings.git_repo || DEFAULT_GIT_REPO;
  const ver = appVersion();
  const tokenSaved = Boolean(readToken());
  const info = await checkRemoteCached(repo, ver.sha, readToken(), 180, fresh);
  const st = readStatus();
  const hb = heartbeatAge();
  const pending = pendingRequest();
  const log = readLog(40);
  const busy = Boolean(pending) || st?.state === "running" || st?.state === "building";
  const behind = info.behind ?? null;
  const flash = await takeFlash();
  const stateMeta = STATE_CN[st?.state ?? "idle"] ?? { text: String(st?.state ?? "未知"), cls: "abadge abadge--draft" };

  return (
    <>
      <AdminTop need="OWNER" me={me.role} title="版本与升级" sub="把改动推到 GitHub，这里检测并一键重建线上">
        <form action={requestUpgrade}>
          <Submit
            variant="primary"
            confirm={busy ? undefined : "确认升级？本站会中断约 1–3 分钟。"}
            title={busy ? "正在升级中" : "git 拉取 main 并重建容器"}
          >
            立即升级
          </Submit>
        </form>
      </AdminTop>

      <div className="admpage">
        <AutoRefresh active={busy} ms={5000} />
        <FlashBar flash={flash} />

        {hb === null ? (
          <div className="aflash aflash--ok" style={{ background: "#fff6ec", borderColor: "#f3dcc0", color: "#8a5a1f" }}>
            <b>升级执行器没有心跳。</b>
            <span style={{ marginLeft: 8 }}>
              点按钮不会有任何反应。Docker 部署就在服务器执行
              <code> docker compose -p img up -d upgrader </code>再回来看；systemd 裸机部署（比如 InstaBox）没有这个容器，直接在服务器跑
              <code> bash scripts/upgrade-systemd.sh </code>即可。
            </span>
          </div>
        ) : hb > 30 ? (
          <div className="aflash" style={{ background: "#fff6ec", borderColor: "#f3dcc0", color: "#8a5a1f" }}>
            <b>执行器心跳停在 {hb} 秒前。</b>
            <span style={{ marginLeft: 8 }}>可能刚重启或卡在构建上，刷新看看。</span>
          </div>
        ) : null}

        <div className="agrid agrid--main">
          <div className="acard">
            <div className="acard__head">
              <h3>线上版本</h3>
              <span className="muted">镜像构建时注入</span>
            </div>
            <div className="acard__body">
              <table className="atable">
                <tbody>
                  <tr>
                    <td className="faint">当前提交</td>
                    <td className="mono">{ver.sha === "unknown" ? "unknown（老镜像，升级一次后生效）" : ver.sha}</td>
                  </tr>
                  <tr>
                    <td className="faint">构建时间</td>
                    <td className="mono">{ver.buildTime === "unknown" ? "—" : ver.buildTime.replace("T", " ").slice(0, 19)}</td>
                  </tr>
                  <tr>
                    <td className="faint">仓库</td>
                    <td className="mono">
                      <a href={`https://github.com/${repo}`} target="_blank" rel="noreferrer">
                        {repo}
                      </a>
                      {tokenSaved ? <span className="faint"> · 已配令牌</span> : <span className="faint"> · 匿名读取</span>}
                    </td>
                  </tr>
                  <tr>
                    <td className="faint">执行器心跳</td>
                    <td className={hb !== null && hb <= 30 ? "" : "faint"}>
                      {hb === null ? "无（sidecar 未运行）" : `${hb} 秒前`}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div className="acard">
            <div className="acard__head">
              <h3>GitHub main</h3>
              <span className="muted">
                {info.cached ? (
                  <>
                    缓存于 {cst(info.cachedAt, 16).slice(11)} ·{" "}
                    <a href="/admin/upgrade?fresh=1">重新检测</a>
                  </>
                ) : info.ok ? (
                  "刚检测"
                ) : (
                  "检测失败"
                )}
              </span>
            </div>
            <div className="acard__body">
              {info.ok ? (
                <>
                  <table className="atable">
                    <tbody>
                      <tr>
                        <td className="faint">最新提交</td>
                        <td className="mono">{info.head?.short ?? "—"}</td>
                      </tr>
                      <tr>
                        <td className="faint">提交说明</td>
                        <td>{info.head?.message ?? "—"}</td>
                      </tr>
                      <tr>
                        <td className="faint">提交时间</td>
                        <td>
                          {info.head?.date ? cst(info.head.date, 19) : "—"}{" "}
                          <span className="faint">（{info.head?.date ? ago(info.head.date) : "—"}）</span>
                        </td>
                      </tr>
                      <tr>
                        <td className="faint">落后</td>
                        <td>
                          {behind === null ? (
                            <span className="faint">{info.note ?? "无法比对"}</span>
                          ) : behind.length === 0 ? (
                            <span className="abadge abadge--pub">已是最新</span>
                          ) : (
                            <span className="abadge abadge--arch">{behind.length} 个提交可升级</span>
                          )}
                        </td>
                      </tr>
                    </tbody>
                  </table>

                  {behind && behind.length > 0 ? (
                    <div style={{ marginTop: 12 }}>
                      <div className="faint" style={{ fontSize: 12, marginBottom: 6 }}>
                        待合入的改动（最新在前）
                      </div>
                      <table className="atable">
                        <tbody>
                          {behind.map((c) => (
                            <tr key={c.sha}>
                              <td className="mono tight">{c.short}</td>
                              <td>{c.message}</td>
                              <td className="tight faint">{cst(c.date, 11)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : null}
                </>
              ) : (
                <p className="muted" style={{ margin: 0 }}>
                  {info.error}
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="agrid agrid--main" style={{ marginTop: 16 }}>
          <div className="acard">
            <div className="acard__head">
              <h3>最近一次升级</h3>
              <span className={stateMeta.cls}>{stateMeta.text}</span>
            </div>
            <div className="acard__body">
              <table className="atable">
                <tbody>
                  <tr>
                    <td className="faint">阶段</td>
                    <td className="mono">{st?.step || "—"}</td>
                  </tr>
                  <tr>
                    <td className="faint">结果</td>
                    <td>{st?.message || "还没有升级过"}</td>
                  </tr>
                  <tr>
                    <td className="faint">目标 / 当前</td>
                    <td className="mono">{st?.sha || "—"}</td>
                  </tr>
                  <tr>
                    <td className="faint">状态时间</td>
                    <td className="faint">{st?.at ? `${st.at.replace("T", " ").slice(0, 19)}（${ago(st.at)}）` : "—"}</td>
                  </tr>
                  {pending ? (
                    <tr>
                      <td className="faint">排队中</td>
                      <td>
                        升级请求已提交（{pending.at}），执行器马上取走
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>

              {log ? (
                <pre
                  className="mono"
                  style={{
                    marginTop: 12,
                    maxHeight: 260,
                    overflow: "auto",
                    fontSize: 11.5,
                    lineHeight: 1.5,
                    background: "rgba(0,0,0,0.03)",
                    padding: 10,
                    borderRadius: 8,
                    whiteSpace: "pre-wrap",
                  }}
                >
                  {log}
                </pre>
              ) : (
                <p className="faint" style={{ marginBottom: 0 }}>
                  暂无构建日志。点右上角『立即升级』后，这里会实时显示 git pull 和 docker build 的输出。
                </p>
              )}
            </div>
          </div>

          <div className="astack" style={{ gap: 16 }}>
            <form action={saveUpgradeSettings} className="acard">
              <div className="acard__head">
                <h3>升级配置</h3>
              </div>
              <div className="acard__body">
                <div className="afield">
                  <label htmlFor="git_repo">GitHub 仓库</label>
                  <input id="git_repo" name="git_repo" type="text" defaultValue={repo} placeholder="owner/name" />
                  <span className="hint">默认 recipeck-commits/bing-daily-wallpaper</span>
                </div>
                <div className="afield">
                  <label htmlFor="git_token">访问令牌（仓库改私有后才需要）</label>
                  <input
                    id="git_token"
                    name="git_token"
                    type="password"
                    autoComplete="new-password"
                    placeholder={tokenSaved ? "已保存，留空表示不改" : "ghp_… / github_pat_…"}
                  />
                  <span className="hint">
                    只用于读取私有仓库、拉代码；保存在 data/upgrade/git-token（权限 600），不进数据库、不进仓库。
                  </span>
                </div>
                <label className="acheck" style={{ marginBottom: 14 }}>
                  <input type="checkbox" name="git_token_clear" />
                  清除已保存的令牌
                </label>
                <Submit>保存配置</Submit>
              </div>
            </form>

            <div className="acard">
              <div className="acard__head">
                <h3>它是怎么工作的</h3>
              </div>
              <div className="acard__body">
                <ol className="muted" style={{ margin: 0, paddingLeft: 18, lineHeight: 1.7, fontSize: 13 }}>
                  <li>你本地改完，commit 并 push 到 GitHub 的 main。</li>
                  <li>这里点『立即升级』——Web 容器只写一个请求文件，碰不到 docker。</li>
                  <li>
                    <code>bing-upgrader</code> 容器（唯一持 docker.sock 的容器）收到请求：
                    <code>git fetch main</code> → <code>git reset --hard</code> →{" "}
                    <code>docker compose up -d --build wallpaper</code>。
                  </li>
                  <li>构建完成容器重建，本站自动回稳；本页刷新后就是新的提交号。</li>
                </ol>
                <p className="hint" style={{ marginTop: 10 }}>
                  站点数据（data/）不在仓库里，升级不会动壁纸、设置和后台账号。服务器目录里的本地改动会被{" "}
                  <code>git reset --hard</code> 覆盖，所以以 GitHub 为准。
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
