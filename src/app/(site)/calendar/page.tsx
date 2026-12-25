import Link from "next/link";
import type { Metadata } from "next";
import { getCalendar, listYears } from "@/lib/queries";
import { media, srcSet } from "@/lib/media";
import { termsOfMonth } from "@/lib/cn-day";
import { Icon } from "@/components/Icons";
import DayPlate from "@/components/DayPlate";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "日历",
  description: "以月历方式翻看每天一张的必应壁纸。",
};

type SP = { [k: string]: string | string[] | undefined };
const str = (v: string | string[] | undefined) =>
  typeof v === "string" ? v : Array.isArray(v) ? v[0] ?? "" : "";

const WEEK = ["日", "一", "二", "三", "四", "五", "六"];

export default async function CalendarPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const now = new Date();
  const year = Number(str(sp.year)) || now.getFullYear();
  const month = Math.min(12, Math.max(1, Number(str(sp.month)) || now.getMonth() + 1));

  const { cells, firstWeekday } = getCalendar(year, month);
  const years = listYears();
  const filled = cells.filter((c) => c.wallpaper).length;
  const terms = termsOfMonth(year, month);

  const prevY = month === 1 ? year - 1 : year;
  const prevM = month === 1 ? 12 : month - 1;
  const nextY = month === 12 ? year + 1 : year;
  const nextM = month === 12 ? 1 : month + 1;

  return (
    <div className="wrap">
      <div className="pagehead">
        <span className="pagehead__kicker mono">Calendar — 一天一张</span>
        <h1 className="pagehead__title">日历</h1>
        <p className="pagehead__lede">
          把每一天摊开看。点击任意一格进入当天壁纸的详情与下载。
        </p>
      </div>

      <div className="monthbar">
        <h2 className="monthbar__title">
          {year} 年 {month} 月
          <small>
            {filled} / {cells.length} 天有图
            {terms.length > 0 && (
              <span className="monthbar__terms">
                {terms.map((t) => (
                  <span key={t.name} className="monthbar__term">
                    {t.name}
                    <i>{Number(t.date.slice(-2))} 日</i>
                  </span>
                ))}
              </span>
            )}
          </small>
        </h2>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <Link className="btn" href={`/calendar?year=${prevY}&month=${prevM}`} aria-label="上个月">
            <Icon name="chevronLeft" size={15} />
            {prevM} 月
          </Link>
          <Link className="btn" href={`/calendar?year=${now.getFullYear()}&month=${now.getMonth() + 1}`}>
            本月
          </Link>
          <Link className="btn" href={`/calendar?year=${nextY}&month=${nextM}`} aria-label="下个月">
            {nextM} 月
            <Icon name="chevronRight" size={15} />
          </Link>
        </div>
      </div>

      <div className="cal">
        {WEEK.map((w) => (
          <div key={w} className="cal__head mono">
            周{w}
          </div>
        ))}
        {Array.from({ length: firstWeekday }).map((_, i) => (
          <div key={`e${i}`} className="cal__cell cal__cell--empty" />
        ))}
        {cells.map((c) => {
          const dnum = String(Number(c.date.slice(-2)));
          if (!c.wallpaper) {
            return (
              <div key={c.date} className="cal__cell cal__cell--empty cal__cell--blank">
                <DayPlate date={c.date} />
              </div>
            );
          }
          const wp = c.wallpaper;
          return (
            <Link key={c.date} href={`/w/${c.date}`} className="cal__cell">
              <img
                src={media(wp.file480)}
                srcSet={srcSet(wp)}
                sizes="(max-width: 760px) 14vw, 13vw"
                alt={wp.titleZh || wp.title || c.date}
                loading="lazy"
                style={{ background: wp.dominant || undefined }}
              />
              <span className="cal__num">{dnum}</span>
              <span className="cal__place">{wp.location || wp.titleZh || ""}</span>
            </Link>
          );
        })}
      </div>

      {years.length > 0 && (
        <div className="filters" style={{ borderBottom: 0, marginTop: 26 }}>
          <span className="filters__label mono">年份</span>
          {years.map((y) => (
            <Link
              key={y.year}
              className="chip"
              href={`/calendar?year=${y.year}&month=1`}
              data-active={String(year) === y.year}
            >
              {y.year}
            </Link>
          ))}
        </div>
      )}
      <div style={{ height: "clamp(40px,6vw,80px)" }} />
    </div>
  );
}
