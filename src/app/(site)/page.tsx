import Link from "next/link";
import { getToday, getLatest, listWallpapers, listTags, listYears } from "@/lib/queries";
import { accentFrom, formatDateCn, formatBytes, shortDate } from "@/lib/color";
import { media, srcSet, fallbackSrc } from "@/lib/media";
import { Icon } from "@/components/Icons";
import WallpaperCard from "@/components/WallpaperCard";
import CopyLink from "@/components/CopyLink";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const settings = getSettings();
  const today = getToday();

  if (!today) {
    return (
      <div className="wrap" style={{ padding: "120px 0" }}>
        <div className="empty">
          <h3>还没有壁纸</h3>
          <p style={{ marginBottom: 18 }}>先跑一次同步，把必应最近的图抓下来：</p>
          <code>node scripts/sync.mjs --days 8</code>
        </div>
      </div>
    );
  }

  const accent = accentFrom(today.palette, today.dominant);
  const d = formatDateCn(today.date);
  const title = today.titleZh || today.title || today.location || "今日壁纸";
  const strip = getLatest(7, today.date);
  const featured = listWallpapers({ status: "PUBLISHED", featured: true, limit: 6 }).items;
  const latest = listWallpapers({ status: "PUBLISHED", limit: 7 }).items;
  const picks = (featured.length >= 3 ? featured : latest)
    .filter((w) => w.id !== today.id)
    .slice(0, 6);
  const tags = listTags().slice(0, 12);
  const years = listYears();
  const total = years.reduce((a, y) => a + y.count, 0);

  return (
    <div style={{ "--accent": accent } as React.CSSProperties}>
      {/* 01 今日 */}
      <section className="hero">
        <img
          className="hero__img"
          src={fallbackSrc(today)}
          srcSet={srcSet(today)}
          sizes="100vw"
          alt={title}
          fetchPriority="high"
          style={{ background: today.dominant || undefined }}
        />
        <div className="hero__scrim" />
        <div className="hero__vertical">
          {[today.location, today.country].filter(Boolean).join(" · ")}
        </div>
        <div className="hero__scroll" aria-hidden="true" />

        <div className="hero__content">
          <div className="wrap">
            <div className="hero__label mono">
              <span className="dot" />
              今日 · {today.date.replace(/-/g, ".")} · {d.week}
            </div>
            <div className="hero__num">
              {d.d}
              <small>
                {d.y}
                <br />
                {d.m} 月
              </small>
            </div>
            <h1 className="hero__title">{title}</h1>
            <div className="hero__meta">
              {today.location && (
                <>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
                    <Icon name="pin" size={14} />
                    {[today.location, today.country].filter(Boolean).join(" · ")}
                  </span>
                  <span className="sep" />
                </>
              )}
              <span>
                {today.width} × {today.height}
              </span>
              <span className="sep" />
              <span>{formatBytes(today.bytes)}</span>
            </div>
            <div className="hero__actions">
              <a className="btn btn--solid" href={`/api/download/${today.id}?size=uhd`}>
                <Icon name="download" size={15} />
                下载 4K 原图
              </a>
              <Link className="btn" href={`/w/${today.date}`}>
                查看详情
                <Icon name="arrowUpRight" size={15} />
              </Link>
              <CopyLink />
            </div>
          </div>
        </div>
      </section>

      {/* 02 最近七天 */}
      {strip.length > 0 && (
        <section className="section">
          <div className="wrap">
            <div className="section__head">
              <div>
                <span className="section__index mono">02 — 最近</span>
                <h2 className="section__title">七天</h2>
              </div>
              <Link className="section__more" href="/archive">
                全部归档
                <Icon name="arrowRight" size={14} />
              </Link>
            </div>
            <div className="strip">
              {strip.map((wp) => (
                <Link key={wp.id} href={`/w/${wp.date}`} className="strip__item">
                  <img
                    src={media(wp.file480)}
                    srcSet={srcSet(wp)}
                    sizes="(max-width: 760px) 50vw, 14vw"
                    alt={wp.titleZh || wp.title || wp.date}
                    loading="lazy"
                    style={{ background: wp.dominant || undefined }}
                  />
                  <span className="strip__date mono">{shortDate(wp.date)}</span>
                  <span className="strip__cap">{wp.location || wp.titleZh || "—"}</span>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 03 精选 */}
      {picks.length > 0 && (
        <section className="section">
          <div className="wrap">
            <div className="section__head">
              <div>
                <span className="section__index mono">03 — 精选</span>
                <h2 className="section__title">值得再看一遍的几张</h2>
              </div>
              <Link className="section__more" href="/calendar">
                按日历翻
                <Icon name="arrowRight" size={14} />
              </Link>
            </div>
            <div className="grid grid--3">
              {picks.map((wp) => (
                <WallpaperCard key={wp.id} wp={wp} />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 04 关于 */}
      <section className="section">
        <div className="wrap">
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "minmax(0,1.1fr) minmax(0,0.9fr)",
              gap: "clamp(28px,5vw,72px)",
              alignItems: "start",
            }}
            className="aboutgrid"
          >
            <div>
              <span className="section__index mono">04 — 关于</span>
              <h2 className="section__title" style={{ marginBottom: 18 }}>
                一天一张，看看这个世界
              </h2>
              <p style={{ color: "var(--muted)", lineHeight: 1.9, maxWidth: "34em" }}>
                {settings.site_desc}
              </p>
              <p style={{ color: "var(--dim)", fontSize: 13, marginTop: 18 }}>
                已收录 <strong style={{ color: "var(--paper)" }}>{total}</strong> 张，覆盖{" "}
                {years.length} 个年份；每张都能下载 4K 原图。
              </p>
            </div>
            <div>
              <span className="mono" style={{ color: "var(--dim)" }}>
                按标签找
              </span>
              <div className="tag-row" style={{ marginTop: 14 }}>
                {tags.map((t) => (
                  <Link key={t.id} href={`/tags/${t.slug}`} className="tag-pill">
                    {t.name} <span style={{ opacity: 0.5 }}>{t.count}</span>
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
