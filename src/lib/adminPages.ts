import type { Role } from "./auth";

export interface AdminPage {
  href: string;
  label: string;
  min: Role;
  group: "内容" | "采集" | "运营" | "系统";
}

/** 后台每个界面的权限要求（唯一来源：侧栏标记 + 页面拦截都读这里） */
export const ADMIN_PAGES: AdminPage[] = [
  { href: "/admin", label: "概览", min: "EDITOR", group: "内容" },
  { href: "/admin/wallpapers", label: "壁纸", min: "EDITOR", group: "内容" },
  { href: "/admin/wallpapers/new", label: "上传新图", min: "EDITOR", group: "内容" },
  { href: "/admin/tags", label: "标签", min: "EDITOR", group: "内容" },
  { href: "/admin/about", label: "关于页", min: "EDITOR", group: "内容" },
  { href: "/admin/sync", label: "同步中心", min: "ADMIN", group: "采集" },
  { href: "/admin/stats", label: "数据统计", min: "EDITOR", group: "采集" },
  { href: "/admin/logs", label: "操作日志", min: "ADMIN", group: "运营" },
  { href: "/admin/api-keys", label: "API 密钥", min: "ADMIN", group: "运营" },
  { href: "/admin/users", label: "用户与角色", min: "OWNER", group: "系统" },
  { href: "/admin/settings", label: "站点设置", min: "OWNER", group: "系统" },
  { href: "/admin/upgrade", label: "版本与升级", min: "OWNER", group: "系统" },
  { href: "/admin/account", label: "我的账号", min: "EDITOR", group: "系统" },
];

const GROUPS: AdminPage["group"][] = ["内容", "采集", "运营", "系统"];

export function pageMeta(pathname: string): AdminPage | undefined {
  if (pathname === "/admin") return ADMIN_PAGES[0];
  let best: AdminPage | undefined;
  for (const p of ADMIN_PAGES) {
    if (p.href === "/admin") continue;
    if (pathname === p.href || pathname.startsWith(p.href + "/")) {
      if (!best || p.href.length > best.href.length) best = p;
    }
  }
  return best;
}

/** 侧栏分组：标出每组每项所需角色 */
export function navGroups(role: Role, can: (r: Role, m: Role) => boolean) {
  return GROUPS.map((g) => ({
    title: g,
    items: ADMIN_PAGES.filter((p) => p.group === g && p.href !== "/admin/account").map((p) => ({
      href: p.href,
      label: p.label,
      min: p.min,
      locked: !can(role, p.min),
    })),
  })).filter((g) => g.items.length > 0);
}
