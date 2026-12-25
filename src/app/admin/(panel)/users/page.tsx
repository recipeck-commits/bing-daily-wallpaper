import { redirect } from "next/navigation";
import AdminTop from "@/components/admin/AdminTop";
import FlashBar from "@/components/admin/FlashBar";
import { Submit } from "@/components/admin/Submit";
import { getCurrentUser, can } from "@/lib/auth";
import { NoAccess } from "@/components/admin/RoleGate";
import { all } from "@/lib/db";
import { createUser, takeFlash, updateUser } from "../../actions";

export const dynamic = "force-dynamic";

const roleText: Record<string, string> = {
  OWNER: "所有者",
  ADMIN: "管理员",
  EDITOR: "编辑",
};

export default async function UsersPage() {
  const me = await getCurrentUser();
  if (!me) redirect("/admin/login");
  if (!can(me.role, "OWNER")) return <NoAccess need="OWNER" role={me.role} />;

  const flash = await takeFlash();
  const users = all("SELECT * FROM admin_user ORDER BY created_at ASC");

  return (
    <>
      <AdminTop need="OWNER" me={me?.role} title="用户与角色" sub="三个等级：编辑 < 管理员 < 所有者" />
      <div className="admpage">
        <FlashBar flash={flash} />

        <div className="acard" style={{ overflow: "hidden" }}>
          <table className="atable">
            <thead>
              <tr>
                <th>账号</th>
                <th className="tight">角色</th>
                <th className="tight">状态</th>
                <th className="tight">最后登录</th>
                <th className="tight">改角色</th>
                <th className="tight">重置密码</th>
                <th className="tight" />
              </tr>
            </thead>
            <tbody>
              {users.map((u) => {
                const isMe = String(u.id) === me?.id;
                return (
                  <tr key={String(u.id)}>
                    <td>
                      <div className="acell-title">
                        <b>
                          {String(u.name || "未署名")}
                          {isMe ? <span className="faint" style={{ fontWeight: 400 }}>（我）</span> : null}
                        </b>
                        <span>{String(u.email)}</span>
                      </div>
                    </td>
                    <td className="tight">
                      <span className="abadge abadge--role">{roleText[String(u.role)] ?? String(u.role)}</span>
                    </td>
                    <td className="tight">
                      <span className={`abadge ${Number(u.active) ? "abadge--pub" : "abadge--arch"}`}>
                        {Number(u.active) ? "启用" : "停用"}
                      </span>
                    </td>
                    <td className="tight faint mono">
                      {u.last_login_at ? String(u.last_login_at).slice(0, 16).replace("T", " ") : "从未"}
                    </td>
                    <td className="tight">
                      <form action={updateUser} className="astack--row">
                        <input type="hidden" name="id" value={String(u.id)} />
                        <input type="hidden" name="action" value="role" />
                        <select name="role" defaultValue={String(u.role)} style={{ height: 27, fontSize: 12, width: 96 }}>
                          <option value="EDITOR">编辑</option>
                          <option value="ADMIN">管理员</option>
                          <option value="OWNER">所有者</option>
                        </select>
                        <Submit className="abtn--sm">改</Submit>
                      </form>
                    </td>
                    <td className="tight">
                      <form action={updateUser} className="astack--row">
                        <input type="hidden" name="id" value={String(u.id)} />
                        <input type="hidden" name="action" value="reset" />
                        <input
                          name="password"
                          type="text"
                          placeholder="留空则随机生成"
                          style={{ width: 150, height: 27, fontSize: 12 }}
                        />
                        <Submit className="abtn--sm">重置</Submit>
                      </form>
                    </td>
                    <td className="tight">
                      <form action={updateUser}>
                        <input type="hidden" name="id" value={String(u.id)} />
                        <input type="hidden" name="action" value="toggle" />
                        <Submit
                          variant={Number(u.active) ? "danger" : "default"}
                          className="abtn--sm"
                          confirm={`${Number(u.active) ? "停用" : "启用"}账号「${u.email}」？`}
                        >
                          {Number(u.active) ? "停用" : "启用"}
                        </Submit>
                      </form>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="acard" style={{ marginTop: 20, maxWidth: 720 }}>
          <div className="acard__head">
            <h3>新增账号</h3>
            <span className="muted">密码至少 8 位</span>
          </div>
          <form action={createUser} className="acard__body">
            <div className="arow">
              <div className="afield">
                <label htmlFor="email">邮箱</label>
                <input id="email" name="email" type="email" required placeholder="editor@local" />
              </div>
              <div className="afield">
                <label htmlFor="name">显示名</label>
                <input id="name" name="name" type="text" placeholder="小王" />
              </div>
            </div>
            <div className="arow">
              <div className="afield">
                <label htmlFor="password">初始密码</label>
                <input id="password" name="password" type="text" required minLength={8} />
              </div>
              <div className="afield">
                <label htmlFor="role">角色</label>
                <select id="role" name="role" defaultValue="EDITOR">
                  <option value="EDITOR">编辑 · 改内容、传图</option>
                  <option value="ADMIN">管理员 · 可删、可同步、管密钥</option>
                  <option value="OWNER">所有者 · 全部权限</option>
                </select>
              </div>
            </div>
            <Submit>创建账号</Submit>
          </form>
        </div>
      </div>
    </>
  );
}
