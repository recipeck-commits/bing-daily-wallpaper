import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser, can } from "@/lib/auth";
import { dashboardCounts } from "@/lib/queries";
import { one } from "@/lib/db";
import { navGroups } from "@/lib/adminPages";
import AdminNav from "@/components/admin/AdminNav";
import { signOut } from "../actions";

export const dynamic = "force-dynamic";

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/admin/login");

  const counts = dashboardCounts();
  const apiKeys = Number(
    one("SELECT COUNT(*) AS c FROM api_key WHERE revoked_at IS NULL")?.c ?? 0,
  );
  const drafts = Number(one("SELECT COUNT(*) AS c FROM wallpaper WHERE status = 'DRAFT'")?.c ?? 0);

  const groups = navGroups(user.role, can).map((g) => ({
    ...g,
    items: g.items.map((it) => ({
      ...it,
      count:
        it.href === "/admin/wallpapers"
          ? counts.total
          : it.href === "/admin/tags"
            ? counts.tags
            : it.href === "/admin/api-keys"
              ? apiKeys
              : undefined,
    })),
  }));

  const initial = (user.name || user.email).slice(0, 1).toUpperCase();

  return (
    <div className="adm">
      <aside className="adm__side">
        <Link href="/admin" className="adm__brand">
          <b>今日之图</b>
          <span>Console</span>
        </Link>

        <AdminNav groups={groups} />

        <div className="adm__side-foot">
          {drafts > 0 ? (
            <Link href="/admin/wallpapers?status=DRAFT" style={{ padding: "0 8px" }}>
              {drafts} 张草稿待发布
            </Link>
          ) : null}
          <Link href="/" target="_blank" style={{ padding: "0 8px" }}>
            打开前台 ↗
          </Link>
          <div className="adm__who">
            <span className="adm__avatar">{initial}</span>
            <span className="adm__who-text">
              <b>{user.name || user.email}</b>
              <span>{user.role}</span>
            </span>
          </div>
          <div className="astack--row" style={{ padding: "0 8px" }}>
            <Link href="/admin/account" className="abtn abtn--ghost abtn--sm">
              账号
            </Link>
            <form action={signOut}>
              <button type="submit" className="abtn abtn--ghost abtn--sm">
                退出
              </button>
            </form>
          </div>
        </div>
      </aside>

      <main className="adm__main">{children}</main>
    </div>
  );
}
