import Link from "next/link";
import AdminTop from "@/components/admin/AdminTop";
import FlashBar from "@/components/admin/FlashBar";
import { Submit } from "@/components/admin/Submit";
import { listTags, listWallpapers, listYears } from "@/lib/queries";
import { getCurrentUser, can } from "@/lib/auth";
import { media } from "@/lib/media";
import { takeFlash, runSync } from "../../actions";
import WallpaperTable, { type Row } from "./WallpaperTable";

export const dynamic = "force-dynamic";

type SP = {
  q?: string;
  status?: string;
  year?: string;
  tag?: string;
  featured?: string;
  page?: string;
  saved?: string;
};

function qs(sp: SP, patch: Record<string, string | undefined>) {
  const merged: Record<string, string> = {};
  for (const [k, v] of Object.entries({ ...sp, ...patch })) {
    if (v && k !== "saved") merged[k] = String(v);
  }
  const s = new URLSearchParams(merged).toString();
  return s ? `?${s}` : "";
}

export default async function WallpapersPage({ searchParams }: { searchParams: Promise<SP> }) {
  const me = await getCurrentUser();
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const user = await getCurrentUser();
  const flash = await takeFlash();

  const status = (sp.status as any) || "ALL";
  const res = listWallpapers({
    q: sp.q,
    status,
    year: sp.year,
    tag: sp.tag,
    featured: sp.featured === "1",
    page,
    limit: 30,
    order: "date_desc",
  });
  const tags = listTags();
  const years = listYears();
  const pages = Math.max(1, Math.ceil(res.total / res.limit));

  const rows: Row[] = res.items.map((w) => ({
    id: w.id,
    date: w.date,
    mkt: w.mkt,
    title: w.titleZh || w.title || "",
    place: [w.location, w.country].filter(Boolean).join(" · "),
    thumb: media(w.file480 || w.file1280 || w.file1920, w.updatedAt),
    status: w.status,
    featured: w.featured ? 1 : 0,
    views: w.views,
    downloads: w.downloads,
  }));

  return (
    <>
      <AdminTop need="EDITOR" me={me?.role} title="壁纸" sub={`共 ${res.total} 张 · 第 ${page}/${pages} 页`}>
        <Link href="/admin/wallpapers/new" className="abtn">
          上传新图
        </Link>
        <form action={runSync}>
          <input type="hidden" name="days" value="8" />
          <Submit variant="primary">同步必应</Submit>
        </form>
      </AdminTop>

      <div className="admpage">
        <FlashBar flash={flash} />

        <div className="acard" style={{ overflow: "hidden" }}>
          <form method="get" className="abar">
            <div className="abfield">
              <input
                type="search"
                name="q"
                defaultValue={sp.q ?? ""}
                placeholder="搜标题 / 地点 / 版权…"
              />
            </div>
            <div className="abfield">
              <select name="status" defaultValue={sp.status ?? "ALL"}>
                <option value="ALL">全部状态</option>
                <option value="PUBLISHED">已发布</option>
                <option value="DRAFT">草稿</option>
                <option value="ARCHIVED">已归档</option>
              </select>
            </div>
            <div className="abfield">
              <select name="year" defaultValue={sp.year ?? ""}>
                <option value="">全部年份</option>
                {years.map((y) => (
                  <option key={y.year} value={y.year}>
                    {y.year}（{y.count}）
                  </option>
                ))}
              </select>
            </div>
            <div className="abfield">
              <select name="tag" defaultValue={sp.tag ?? ""}>
                <option value="">全部标签</option>
                {tags.map((t) => (
                  <option key={t.slug} value={t.slug}>
                    {t.name}（{t.count}）
                  </option>
                ))}
              </select>
            </div>
            <label className="acheck" style={{ fontSize: 12.5 }}>
              <input type="checkbox" name="featured" value="1" defaultChecked={sp.featured === "1"} />
              仅精选
            </label>
            <Submit className="abtn--sm">筛选</Submit>
            {sp.q || sp.tag || sp.year || sp.featured || (sp.status && sp.status !== "ALL") ? (
              <Link href="/admin/wallpapers" className="abtn abtn--ghost abtn--sm">
                重置
              </Link>
            ) : null}
          </form>

          <WallpaperTable items={rows} canDelete={!!user && can(user.role, "ADMIN")} />
        </div>

        {pages > 1 ? (
          <div className="apager" style={{ borderTop: 0, marginTop: 12, padding: "0 4px" }}>
            <span>
              {res.total} 张中的 {(page - 1) * res.limit + 1}–{Math.min(page * res.limit, res.total)}
            </span>
            <span className="astack--row">
              {page > 1 ? (
                <Link href={`/admin/wallpapers${qs(sp, { page: String(page - 1) })}`} className="abtn abtn--sm">
                  ← 上一页
                </Link>
              ) : null}
              {page < pages ? (
                <Link href={`/admin/wallpapers${qs(sp, { page: String(page + 1) })}`} className="abtn abtn--sm">
                  下一页 →
                </Link>
              ) : null}
            </span>
          </div>
        ) : null}
      </div>
    </>
  );
}
