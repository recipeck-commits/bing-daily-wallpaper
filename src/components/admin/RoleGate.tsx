import Link from "next/link";
import type { Role } from "@/lib/auth";

const ROLE_CN: Record<Role, string> = { EDITOR: "编辑", ADMIN: "管理员", OWNER: "站长" };

export function RoleTag({ role }: { role: Role }) {
  const cls = role === "OWNER" ? "arole arole--owner" : role === "ADMIN" ? "arole arole--admin" : "arole";
  return <span className={cls}>{role}</span>;
}

/** 低权限角色直接访问敏感页时展示（不是 404，也不泄露内容） */
export function NoAccess({ need, role }: { need: Role; role: Role }) {
  return (
    <div className="admpage">
      <div className="anoaccess">
        <div style={{ marginBottom: 10 }}>
          <RoleTag role={need} />
        </div>
        <h2>这个界面需要 {ROLE_CN[need]}（{need}）权限</h2>
        <p>
          你当前是 {ROLE_CN[role]}（{role}），可以继续使用概览、壁纸、标签、统计等界面。
          需要更高权限请让站长在「用户与角色」里调整。
        </p>
        <Link href="/admin" className="abtn">
          回到概览
        </Link>
      </div>
    </div>
  );
}
