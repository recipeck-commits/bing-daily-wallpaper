import type { ReactNode } from "react";
import type { Role } from "@/lib/auth";
import { RoleTag } from "./RoleGate";

export default function AdminTop({
  title,
  sub,
  need,
  me,
  children,
}: {
  title: string;
  sub?: string;
  /** 本界面所需的最低角色，会显示在标题右侧作为标记 */
  need?: Role;
  /** 当前登录角色 */
  me?: Role;
  children?: ReactNode;
}) {
  return (
    <header className="admtop">
      <div className="admtop__title">
        <h1>{title}</h1>
        {sub ? <p>{sub}</p> : null}
      </div>
      {(need || me) && (
        <div className="admtop__meta">
          {need ? (
            <span title={`需要 ${need} 权限才能使用本界面`}>
              <RoleTag role={need} />
            </span>
          ) : null}
          {me ? <span className="arole">当前 {me}</span> : null}
        </div>
      )}
      {children ? <div className="admtop__actions">{children}</div> : null}
    </header>
  );
}
