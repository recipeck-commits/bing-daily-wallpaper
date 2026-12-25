import { dayInfo } from "@/lib/cn-day";

/**
 * 没有壁纸的日期展示：大字日期 + 农历 + 节气 / 节日。
 * variant="cell" 用于日历格子，variant="page" 用于整页（当天没有图时）。
 */
export default function DayPlate({
  date,
  variant = "cell",
}: {
  date: string;
  variant?: "cell" | "page";
}) {
  const info = dayInfo(date);
  const marks = [
    ...info.festivals.map((f) => ({ text: f, kind: "fest" as const })),
    ...(info.term ? [{ text: info.term, kind: "term" as const }] : []),
  ];

  if (variant === "page") {
    return (
      <div className="dayplate dayplate--page">
        <div className="dayplate__eyebrow mono">
          {info.date.replace(/-/g, ".")} · {info.weekday} · 农历{info.ganzhi}年
        </div>
        <div className="dayplate__num dayplate__num--page">{info.day}</div>
        <div className="dayplate__lunar dayplate__lunar--page">
          {info.lunar}
          <span className="dayplate__sep">·</span>
          {info.month} 月 {info.day} 日
        </div>
        <div className="dayplate__marks dayplate__marks--page">
          {marks.length > 0 ? (
            marks.map((m) => (
              <span key={m.text} className={`dayplate__mark dayplate__mark--${m.kind}`}>
                {m.text}
              </span>
            ))
          ) : (
            <span className="dayplate__mark dayplate__mark--plain">平常的一天</span>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="dayplate" data-week={info.weekdayIndex}>
      <span className="dayplate__num">{info.day}</span>
      <span className="dayplate__lunar">{info.lunar}</span>
      {marks.length > 0 && (
        <span className="dayplate__marks">
          {marks.slice(0, 2).map((m) => (
            <span key={m.text} className={`dayplate__mark dayplate__mark--${m.kind}`}>
              {m.text}
            </span>
          ))}
        </span>
      )}
    </div>
  );
}
