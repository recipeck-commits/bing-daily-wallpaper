import { redirect } from "next/navigation";
import AdminTop from "@/components/admin/AdminTop";
import FlashBar from "@/components/admin/FlashBar";
import { Submit } from "@/components/admin/Submit";
import { getCurrentUser, can } from "@/lib/auth";
import { NoAccess } from "@/components/admin/RoleGate";
import { all } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { createApiKey, deleteApiKey, takeFlash, toggleApiKey } from "../../actions";

export const dynamic = "force-dynamic";

export default async function ApiKeysPage() {
  const me = await getCurrentUser();
  if (!me) redirect("/admin/login");
  if (!can(me.role, "ADMIN")) return <NoAccess need="ADMIN" role={me.role} />;

  const flash = await takeFlash();
  const settings = getSettings();
  const keys = all("SELECT * FROM api_key ORDER BY created_at DESC");

  return (
    <>
      <AdminTop need="ADMIN" me={me?.role} title="API 密钥" sub="给外部脚本或前端小工具读壁纸列表用">
        <a href="/developers" target="_blank" className="abtn">
          接口文档 ↗
        </a>
      </AdminTop>

      <div className="admpage">
        <FlashBar flash={flash} />

        <div className="aflash aflash--ok" style={{ background: "#f7f6f2", borderColor: "#e7e3d9", color: "#4a473f" }}>
          <div>
            <b>公开接口当前{settings.public_api === "1" ? "已开启" : "已关闭"}。</b>
            <span style={{ marginLeft: 6 }}>
              开启时任何人都能读 <code>/api/wallpapers</code>；关闭后必须带
              <code>X-API-Key</code> 才能访问。密钥只在生成时显示一次。
            </span>
          </div>
        </div>

        <div className="agrid agrid--main">
          <div className="acard">
            <div className="acard__head">
              <h3>已生成的密钥</h3>
              <span className="muted">{keys.length} 个</span>
            </div>
            <table className="atable">
              <thead>
                <tr>
                  <th>名称</th>
                  <th className="tight">前缀</th>
                  <th className="tight">状态</th>
                  <th className="tight">最后使用</th>
                  <th className="tight" />
                </tr>
              </thead>
              <tbody>
                {keys.length ? (
                  keys.map((k) => {
                    const live = !k.revoked_at;
                    return (
                    <tr key={String(k.id)}>
                      <td style={{ fontWeight: 500 }}>{String(k.name)}</td>
                      <td className="tight">
                        <span className="abadge abadge--key">{String(k.prefix)}…</span>
                      </td>
                      <td className="tight">
                        <span className={`abadge ${live ? "abadge--pub" : "abadge--arch"}`}>
                          {live ? "可用" : "已停用"}
                        </span>
                      </td>
                      <td className="tight faint mono">
                        {k.last_used_at ? String(k.last_used_at).slice(0, 16).replace("T", " ") : "从未"}
                      </td>
                      <td className="tight">
                        <span className="astack--row">
                          <form action={toggleApiKey}>
                            <input type="hidden" name="id" value={String(k.id)} />
                            <Submit className="abtn--sm">{live ? "停用" : "启用"}</Submit>
                          </form>
                          {can(me.role, "OWNER") ? (
                            <form action={deleteApiKey}>
                              <input type="hidden" name="id" value={String(k.id)} />
                              <Submit variant="danger" className="abtn--sm" confirm={`删除密钥「${k.name}」？`}>
                                删除
                              </Submit>
                            </form>
                          ) : null}
                        </span>
                      </td>
                    </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={5} className="aempty">
                      还没有密钥。右侧生成一个。
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <form action={createApiKey} className="acard">
            <div className="acard__head">
              <h3>生成新密钥</h3>
            </div>
            <div className="acard__body">
              <div className="afield">
                <label htmlFor="name">用途备注</label>
                <input id="name" name="name" type="text" placeholder="例如：家里的小电视看板" required />
              </div>
              <Submit>生成</Submit>
              <p className="faint" style={{ fontSize: 12, marginTop: 12, lineHeight: 1.7 }}>
                生成后只显示一次完整密钥，请立刻复制保存。数据库里只存它的 SHA-256。
              </p>
            </div>
          </form>
        </div>
      </div>
    </>
  );
}
