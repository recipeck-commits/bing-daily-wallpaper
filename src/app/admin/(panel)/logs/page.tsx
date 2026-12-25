import Link from "next/link";
import { redirect } from "next/navigation";
import AdminTop from "@/components/admin/AdminTop";
import { Submit } from "@/components/admin/Submit";
import { getCurrentUser, can } from "@/lib/auth";
import { NoAccess } from "@/components/admin/RoleGate";
import { listLogs } from "@/lib/queries";
import { all } from "@/lib/db";

export const dynamic = "force-dynamic";

type SP = { actor?: string; action?: string; page?: string };

export default async function LogsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const me = await getCurrentUser();
  if (!me) redirect("/admin/login");
  if (!can(me.role, "ADMIN")) return <NoAccess need="ADMIN" role={me.role} />;

  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const res = listLogs({ actor: sp.actor, action: sp.action, page });
  const actions = all("SELECT action, COUNT(*) AS c FROM audit_log GROUP BY action ORDER BY c DESC").map(
    (r) => ({ action: String(r.action), count: Number(r.c) }),
  );

  return (
    <>
      <AdminTop need="ADMIN" me={me?.role} title="操作日志" sub={`共 ${res.total} 条 · 每次改动都记一笔`} />
      <div className="admpage">
        <div className="acard" style={{ overflow: "hidden" }}>
          <form method="get" className="abar">
            <div className="abfield">
              <input
                type="search"
                name="actor"
                defaultValue={sp.actor ?? ""}
                placeholder="按操作人筛"
              />
            </div>
            <div className="abfield">
              <select name="action" defaultValue={sp.action ?? ""}>
                <option value="">全部动作</option>
                {actions.map((a) => (
                  <option key={a.action} value={a.action}>
                    {a.action}（{a.count}）
                  </option>
                ))}
              </select>
            </div>
            <Submit className="abtn--sm">筛选</Submit>
            {sp.actor || sp.action ? (
              <Link href="/admin/logs" className="abtn abtn--ghost abtn--sm">
                重置
              </Link>
            ) : null}
          </form>

          <table className="atable">
            <thead>
              <tr>
                <th className="tight">时间</th>
                <th className="tight">操作人</th>
                <th className="tight">动作</th>
                <th className="tight">对象</th>
                <th>详情</th>
                <th className="tight">IP</th>
              </tr>
            </thead>
            <tbody>
              {res.items.length ? (
                res.items.map((l) => (
                  <tr key={l.id}>
                    <td className="tight mono faint">{l.createdAt.slice(0, 16).replace("T", " ")}</td>
                    <td className="tight">{l.actorName || "system"}</td>
                    <td className="tight">
                      <span className="alog">
                        <code>{l.action}</code>
                      </span>
                    </td>
                    <td className="tight faint">
                      {l.targetType}:{l.targetId.slice(0, 12)}
                    </td>
                    <td className="alog" style={{ maxWidth: 460 }}>
                      <span className="faint" style={{ wordBreak: "break-all" }}>
                        {l.meta.replace(/^\{|\}$/g, "").slice(0, 160)}
                      </span>
                    </td>
                    <td className="tight mono faint">{l.ip}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="aempty">
                    没有匹配的日志。
                  </td>
                </tr>
              )}
            </tbody>
          </table>

          {res.pages > 1 ? (
            <div className="apager">
              <span>
                第 {res.page} / {res.pages} 页
              </span>
              <span className="astack--row">
                {res.page > 1 ? (
                  <Link
                    href={`/admin/logs?${new URLSearchParams({ ...sp, page: String(res.page - 1) } as any).toString()}`}
                    className="abtn abtn--sm"
                  >
                    ← 上一页
                  </Link>
                ) : null}
                {res.page < res.pages ? (
                  <Link
                    href={`/admin/logs?${new URLSearchParams({ ...sp, page: String(res.page + 1) } as any).toString()}`}
                    className="abtn abtn--sm"
                  >
                    下一页 →
                  </Link>
                ) : null}
              </span>
            </div>
          ) : null}
        </div>
      </div>
    </>
  );
}
