import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import {
  getWallpaperByDate,
  getNeighbors,
  getNeighborsAny,
  getRelated,
} from "@/lib/queries";
import { accentFrom, formatBytes, formatDateCn, shortDate } from "@/lib/color";
import { media, srcSet, fallbackSrc } from "@/lib/media";
import { isDateStr, dayInfo } from "@/lib/cn-day";
import { Icon } from "@/components/Icons";
import DayPlate from "@/components/DayPlate";
import ImageZoom from "@/components/ImageZoom";
import CopyLink from "@/components/CopyLink";
import KeyNav from "@/components/KeyNav";
import ViewBeacon from "@/components/ViewBeacon";
import WallpaperCard from "@/components/WallpaperCard";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ date: string }>;
}): Promise<Metadata> {
  const { date } = await params;
  const wp = getWallpaperByDate(date);
  if (!wp) {
    if (!isDateStr(date)) return { title: "日期不存在" };
    const info = dayInfo(date);
    const mark = info.festivals[0] || info.term;
    return {
      title: `${mark ? `${mark} · ` : ""}${date}（这一天没有壁纸）`,
      description: `${date} ${info.weekday}，农历${info.lunar}${info.term ? `，${info.term}` : ""}${
        info.festivals.length ? `，${info.festivals.join("、")}` : ""
      }。`,
    };
  }
  const title = wp.titleZh || wp.title || wp.location || date;
  return {
    title: `${title} · ${date}`,
    description: `${date} 必应壁纸${wp.location ? ` · ${wp.location}` : ""}。${wp.copyright}`,
    openGraph: {
      title,
      images: [fallbackSrc(wp)],
      type: "article",
    },
  };
}

export default async function DetailPage({
  params,
}: {
  params: Promise<{ date: string }>;
}) {
  const { date } = await params;
  const wp = getWallpaperByDate(date);
  if (!wp) {
    if (!isDateStr(date)) notFound();
    // 这一天没有壁纸：仍然值得有一页——大字日期 + 农历 + 节气 / 节日
    const info = dayInfo(date);
    const { prev, next } = getNeighborsAny(date);
    const mark = info.festivals[0] || info.term;
    const title = mark ? `${mark} · ${date}` : date;
    return (
      <div className="wrap">
        <div className="pagehead">
          <span className="pagehead__kicker mono">Blank — 这一天没有壁纸</span>
          <h1 className="pagehead__title">{title}</h1>
          <p className="pagehead__lede">
            必应这一天没有放出新图，或者图还没同步下来。日期本身还是值得看一眼的。
          </p>
        </div>

        <section className="dayblank">
          <DayPlate date={date} variant="page" />
          <div className="dayblank__side">
            <dl className="meta-list">
              <div className="meta-row">
                <dt>公历</dt>
                <dd>
                  {info.year} 年 {info.month} 月 {info.day} 日 · {info.weekday}
                </dd>
              </div>
              <div className="meta-row">
                <dt>农历</dt>
                <dd>
                  {info.ganzhi}年 {info.lunar}
                </dd>
              </div>
              <div className="meta-row">
                <dt>节气</dt>
                <dd>{info.term || "—"}</dd>
              </div>
              <div className="meta-row">
                <dt>节日</dt>
                <dd>{info.festivals.length ? info.festivals.join(" · ") : "—"}</dd>
              </div>
            </dl>
            <div className="dayblank__actions">
              <Link className="btn" href={`/calendar?year=${info.year}&month=${info.month}`}>
                <Icon name="grid" size={14} />
                回到 {info.month} 月日历
              </Link>
              {prev && (
                <Link className="btn" href={`/w/${prev.date}`}>
                  前一张 · {shortDate(prev.date)}
                </Link>
              )}
              {next && (
                <Link className="btn" href={`/w/${next.date}`}>
                  后一张 · {shortDate(next.date)}
                </Link>
              )}
            </div>
          </div>
        </section>
        <div style={{ height: "clamp(30px,5vw,70px)" }} />
      </div>
    );
  }

  const accent = accentFrom(wp.palette, wp.dominant);
  const d = formatDateCn(wp.date);
  const title = wp.titleZh || wp.title || wp.location || "未命名";
  const { prev, next } = getNeighbors(wp.date, wp.mkt);
  const related = getRelated(wp, 4);

  const downloads = [
    { key: "uhd", label: "4K 原图", size: formatBytes(wp.bytes), hint: `${wp.width}×${wp.height} · JPG` },
    { key: "1920", label: "1920 WebP", size: "HD", hint: "适合桌面 / 电视" },
    { key: "1280", label: "1280 WebP", size: "轻量", hint: "适合平板 / 网页" },
    { key: "480", label: "480 WebP", size: "缩略", hint: "适合手机 / 列表" },
  ];

  return (
    <div style={{ "--accent": accent } as React.CSSProperties}>
      <KeyNav prev={prev?.date} next={next?.date} />
      <ViewBeacon id={wp.id} />
      <div className="wrap">
        <div className="detail">
          <div className="detail__left">
            <figure className="detail__figure">
              <ImageZoom
                src={fallbackSrc(wp)}
                srcSet={srcSet(wp)}
                alt={`${title}${wp.location ? ` · ${wp.location}` : ""}`}
              />
            </figure>

            <div className="navpair" style={{ marginTop: "auto" }}>
              {prev ? (
                <Link href={`/w/${prev.date}`}>
                  <span className="dir mono">← 前一天</span>
                  <span className="t">{prev.titleZh || prev.title || shortDate(prev.date)}</span>
                </Link>
              ) : (
                <div className="navpair__empty">
                  <span className="dir mono">← 前一天</span>
                  <span>已经是最早的一张</span>
                </div>
              )}
              {next ? (
                <Link href={`/w/${next.date}`}>
                  <span className="dir mono">后一天 →</span>
                  <span className="t">{next.titleZh || next.title || shortDate(next.date)}</span>
                </Link>
              ) : (
                <div className="navpair__empty" style={{ alignItems: "flex-end", textAlign: "right" }}>
                  <span className="dir mono">后一天 →</span>
                  <span>已是最新的一张</span>
                </div>
              )}
            </div>
          </div>

          <aside className="detail__side">
            <div className="detail__eyebrow mono">
              <span className="dot" style={{ width: 5, height: 5, borderRadius: "50%", background: "var(--accent)" }} />
              {wp.date.replace(/-/g, ".")} · {d.week}
            </div>
            <h1 className="detail__title">{title}</h1>
            <div className="detail__sub">
              {[wp.location, wp.country].filter(Boolean).join(" · ") || "必应每日壁纸"}
            </div>

            {wp.description && (
              <p className="detail__desc">{wp.description}</p>
            )}

            <dl className="meta-list">
              <div className="meta-row">
                <dt>日期</dt>
                <dd>
                  {d.y} 年 {d.m} 月 {d.d} 日
                </dd>
              </div>
              <div className="meta-row">
                <dt>分辨率</dt>
                <dd>
                  {wp.width} × {wp.height}
                </dd>
              </div>
              <div className="meta-row">
                <dt>原图体积</dt>
                <dd>{formatBytes(wp.bytes)}</dd>
              </div>
              <div className="meta-row">
                <dt>来源</dt>
                <dd>Bing 每日壁纸</dd>
              </div>
              <div className="meta-row">
                <dt>浏览 / 下载</dt>
                <dd>
                  {wp.views} / {wp.downloads}
                </dd>
              </div>
            </dl>

            {wp.palette.length > 0 && (
              <>
                <span className="mono" style={{ color: "var(--dim)" }}>
                  画面色彩
                </span>
                <div className="palette-row" style={{ marginTop: 10 }}>
                  {wp.palette.map((c) => (
                    <span key={c} className="swatch" style={{ background: c }} title={c} />
                  ))}
                </div>
              </>
            )}

            <div className="dl-group">
              {downloads.map((item) => (
                <a key={item.key} className="dl-row" href={`/api/download/${wp.id}?size=${item.key}`}>
                  <span style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <Icon name="download" size={15} style={{ color: "var(--dim)" }} />
                    {item.label}
                    <span className="size" style={{ fontSize: 11 }}>
                      {item.hint}
                    </span>
                  </span>
                  <span className="size">{item.size}</span>
                </a>
              ))}
            </div>

            {wp.tags.length > 0 && (
              <div className="tag-row">
                {wp.tags.map((t) => (
                  <Link key={t.id} href={`/tags/${t.slug}`} className="tag-pill">
                    {t.name}
                  </Link>
                ))}
              </div>
            )}

            <div style={{ display: "flex", gap: 8, marginBottom: 22 }}>
              <CopyLink />
              <Link className="btn" href={`/archive?q=${encodeURIComponent(wp.location || title)}`}>
                <Icon name="grid" size={14} />
                相似地点
              </Link>
            </div>

            <div className="copyright">
              {wp.copyright}
              {wp.copyrightUrl && (
                <>
                  {" · "}
                  <a href={wp.copyrightUrl} target="_blank" rel="noreferrer" style={{ whiteSpace: "nowrap" }}>
                    查看来源
                  </a>
                </>
              )}
              <br />
              图片版权归原作者所有，仅供个人欣赏与非商业使用。
            </div>
          </aside>
        </div>

        {related.length > 0 && (
          <section className="section">
            <div className="section__head">
              <div>
                <span className="section__index mono">继续看</span>
                <h2 className="section__title">相关的几张</h2>
              </div>
              <Link className="section__more" href="/archive">
                全部壁纸
                <Icon name="arrowRight" size={14} />
              </Link>
            </div>
            <div className="grid grid--4">
              {related.map((r) => (
                <WallpaperCard key={r.id} wp={r} />
              ))}
            </div>
          </section>
        )}
      </div>
      <div style={{ height: "clamp(30px,5vw,70px)" }} />
    </div>
  );
}
