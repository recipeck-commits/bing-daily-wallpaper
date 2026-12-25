import AdminTop from "@/components/admin/AdminTop";
import FlashBar from "@/components/admin/FlashBar";
import { Submit } from "@/components/admin/Submit";
import { getCurrentUser } from "@/lib/auth";
import { changeOwnPassword, takeFlash, updateUser } from "../../actions";

export const dynamic = "force-dynamic";

export default async function AccountPage() {
  const me = await getCurrentUser();
  const user = await getCurrentUser();
  const flash = await takeFlash();

  return (
    <>
      <AdminTop need="EDITOR" me={me?.role} title="账号" sub={user?.email} />
      <div className="admpage">
        <FlashBar flash={flash} />

        <div className="agrid agrid--2">
          <form action={updateUser} className="acard">
            <div className="acard__head">
              <h3>资料</h3>
              <span className="muted">{user?.role}</span>
            </div>
            <div className="acard__body">
              <input type="hidden" name="id" value={user?.id} />
              <input type="hidden" name="action" value="profile" />
              <div className="afield">
                <label htmlFor="name">显示名</label>
                <input id="name" name="name" type="text" defaultValue={user?.name ?? ""} />
                <span className="hint">出现在操作日志与页脚署名里。</span>
              </div>
              <Submit>保存资料</Submit>
            </div>
          </form>

          <form action={changeOwnPassword} className="acard">
            <div className="acard__head">
              <h3>改密码</h3>
              <span className="muted">改完要重新登录</span>
            </div>
            <div className="acard__body">
              <div className="afield">
                <label htmlFor="current">当前密码</label>
                <input id="current" name="current" type="password" autoComplete="current-password" required />
              </div>
              <div className="afield">
                <label htmlFor="next">新密码</label>
                <input
                  id="next"
                  name="next"
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  required
                />
                <span className="hint">至少 8 位。改完所有设备上的登录都会失效。</span>
              </div>
              <Submit>改密码</Submit>
            </div>
          </form>
        </div>
      </div>
    </>
  );
}
