import Link from "next/link";
import type { Metadata } from "next";
import { listWallpapers, listTags, listYears } from "@/lib/queries";
import WallpaperCard from "@/components/WallpaperCard";
import { Icon } from "@/components/Icons";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "归档",
  description: "按年份、标签、关键词浏览全部必应每日壁纸。",
};

type SP = { [k: string]: string | string[] | undefined };

function str(v: string | string[] | undefined): string {
  return typeof v === "string" ? v : Array.isArray(v) ? v[0] ?? "" : "";
}

function qs(base: Record<string, string>, patch: Record<string, string | number | undefined>) {
  const p = new URLSearchParams(base);
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined || v === "" || v === null) p.delete(k);
    else p.set(k, String(v));
  }
  const s = p.toString();
  return s ? `?${s}` : "";
}

export default async function ArchivePage({
  searchParams,
}: {
  searchParams: Promise<SP>;
}) {
  const sp = await searchParams;
  const page = Math.max(1, Number(str(sp.page) || 1));
  const year = str(sp.year);
  const tag = str(sp.tag);
  const q = str(sp.q);
  const featured = str(sp.featured) === "1";

  const { items, total, limit } = listWallpapers({
    status: "PUBLISHED",
    year: year || undefined,
    tag: tag || undefined,
    q: q || undefined,
    featured: featured || undefined,
    page,
    limit: 24,
    order: "date_desc",
  });

  const years = listYears();
  const tags = listTags().slice(0, 12);
  const pages = Math.max(1, Math.ceil(total / limit));
  const base = { year, tag, q, featured: featured ? "1" : "" };

  const pageNums: number[] = [];
  const from = Math.max(1, page - 2);
  const to = Math.min(pages, from + 4);
  for (let i = from; i <= to; i++) pageNums.push(i);

  return (
    <div className="wrap">
      <div className="pagehead">
        <span className="pagehead__kicker mono">
          Archive — {years.length > 0 ? `${years[years.length - 1].year} 至今` : "暂无"}
        </span>
        <h1 className="pagehead__title">全部壁纸</h1>
        <p className="pagehead__lede">
          共 {total} 张。按年份、标签或关键词筛选；点开任意一张可查看拍摄地、色彩与各分辨率下载。
        </p>
      </div>

      <div className="filters">
        <span className="filters__label mono">年份</span>
        <Link className="chip" href={`/archive${qs(base, { year: "", page: 1 })}`} data-active={!year}>
          全部
        </Link>
        {years.map((y) => (
          <Link
            key={y.year}
            className="chip"
            href={`/archive${qs(base, { year: y.year, page: 1 })}`}
            data-active={year === y.year}
          >
            {y.year}
            <span style={{ opacity: 0.45 }}>{y.count}</span>
          </Link>
        ))}
        <Link
          className="chip"
          href={`/archive${qs(base, { featured: featured ? "" : "1", page: 1 })}`}
          data-active={featured}
        >
          <Icon name="star" size={13} />
          仅精选
        </Link>
        <form className="searchbox" action="/archive" method="get">
          {year && <input type="hidden" name="year" value={year} />}
          {tag && <input type="hidden" name="tag" value={tag} />}
          <Icon name="search" size={15} style={{ color: "var(--dim)", flex: "none" }} />
          <input name="q" defaultValue={q} placeholder="搜地点、标题、标签…" aria-label="搜索壁纸" />
        </form>
      </div>

      {tags.length > 0 && (
        <div className="filters" style={{ borderBottom: 0, paddingTop: 0, marginBottom: 22 }}>
          <span className="filters__label mono">标签</span>
          {tags.map((t) => (
            <Link
              key={t.id}
              className="chip chip--tag"
              href={`/archive${qs(base, { tag: tag === t.slug ? "" : t.slug, page: 1 })}`}
              data-active={tag === t.slug}
            >
              {t.name}
              <span style={{ opacity: 0.45 }}>{t.count}</span>
            </Link>
          ))}
        </div>
      )}

      {items.length === 0 ? (
        <div className="empty">
          <h3>没有匹配的壁纸</h3>
          <p>换个年份或标签试试。</p>
        </div>
      ) : (
        <div className="grid grid--4">
          {items.map((wp) => (
            <WallpaperCard key={wp.id} wp={wp} />
          ))}
        </div>
      )}

      {pages > 1 && (
        <nav className="pager" aria-label="分页">
          {page > 1 && (
            <Link href={`/archive${qs(base, { page: page - 1 })}`} aria-label="上一页">
              <Icon name="chevronLeft" size={15} />
            </Link>
          )}
          {pageNums[0] > 1 && <span>…</span>}
          {pageNums.map((n) => (
            <Link
              key={n}
              href={`/archive${qs(base, { page: n })}`}
              aria-current={n === page ? "page" : undefined}
            >
              {n}
            </Link>
          ))}
          {pageNums[pageNums.length - 1] < pages && <span>…</span>}
          {page < pages && (
            <Link href={`/archive${qs(base, { page: page + 1 })}`} aria-label="下一页">
              <Icon name="chevronRight" size={15} />
            </Link>
          )}
        </nav>
      )}
      <div style={{ height: "clamp(40px,6vw,80px)" }} />
    </div>
  );
}
