"use client";

import { useEffect, useRef, useState } from "react";

/**
 * 服务器时钟：以服务端渲染时刻为基准，按本机经过时间往后推，
 * 显示的是「服务器时间」（按服务器时区格式化），不是访客本机时间。
 */
export default function ServerClock({
  iso,
  tz,
  offsetMin,
}: {
  iso: string;
  tz: string;
  offsetMin: number;
}) {
  const base = useRef(new Date(iso).getTime()).current;
  const [ms, setMs] = useState(() => base);
  const [tzDiff, setTzDiff] = useState<number | null>(null);

  useEffect(() => {
    const mountedAt = Date.now();
    setTzDiff(Math.round((-new Date().getTimezoneOffset() - offsetMin) / 60));
    const tick = () => setMs(base + (Date.now() - mountedAt));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [base, offsetMin]);

  const d = new Date(ms);
  const parts = new Intl.DateTimeFormat("zh-CN", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
    weekday: "short",
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";

  return (
    <div className="srv__clock">
      <div className="srv__time mono">
        {get("hour")}:{get("minute")}:{get("second")}
      </div>
      <div className="srv__date">
        {get("year")}.{get("month")}.{get("day")} {get("weekday")}
        {tzDiff !== null && tzDiff !== 0 && (
          <span className="srv__note">
            比本机{tzDiff > 0 ? "快" : "慢"} {Math.abs(tzDiff)} 小时
          </span>
        )}
        {tzDiff === 0 && <span className="srv__note">与本机同一时区</span>}
      </div>
    </div>
  );
}
