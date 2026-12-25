"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Icon } from "./Icons";
import WeatherChip from "./WeatherChip";

const NAV = [
  { href: "/archive", label: "归档" },
  { href: "/calendar", label: "日历" },
  { href: "/tags", label: "标签" },
  { href: "/about", label: "关于" },
  { href: "/developers", label: "开放接口" },
];

export default function TopBar({
  site,
  today,
  weatherCity,
  weatherOn,
}: {
  site: string;
  today: string;
  weatherCity?: string;
  weatherOn?: boolean;
}) {
  const pathname = usePathname() || "/";
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  return (
    <header className="bar">
      <div className="bar__inner">
        <Link href="/" className="brand" aria-label={site}>
          <span className="brand__mark" />
          <span className="brand__name">{site}</span>
        </Link>
        {pathname === "/" ? <WeatherChip city={weatherCity || "温州"} enabled={weatherOn !== false} /> : null}
        <nav className="nav">
          {NAV.slice(0, 4).map((n) => (
            <Link
              key={n.href}
              href={n.href}
              data-active={pathname === n.href || pathname.startsWith(n.href + "/")}
            >
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="bar__right">
          <span className="bar__date mono">{today}</span>
          <Link href="/archive" className="icon-btn" aria-label="搜索壁纸">
            <Icon name="search" size={17} />
          </Link>
          <Link href="/admin" className="icon-btn" aria-label="后台">
            <Icon name="grid" size={16} />
          </Link>
          <button
            type="button"
            className="icon-btn navtoggle"
            onClick={() => setOpen(true)}
            aria-label="打开菜单"
            aria-expanded={open}
          >
            <Icon name="menu" size={18} />
          </button>
        </div>
      </div>

      {open && (
        <div className="mnav" role="dialog" aria-modal="true">
          <div className="mnav__head">
            <span className="brand__name" style={{ fontSize: 18 }}>
              {site}
            </span>
            <button
              type="button"
              className="icon-btn"
              onClick={() => setOpen(false)}
              aria-label="关闭菜单"
            >
              <Icon name="close" size={20} />
            </button>
          </div>
          <nav className="mnav__links">
            {NAV.map((n, i) => (
              <Link key={n.href} href={n.href}>
                <span className="mono">{String(i + 1).padStart(2, "0")}</span>
                {n.label}
              </Link>
            ))}
            <Link href="/admin">
              <span className="mono">06</span>
              管理后台
            </Link>
          </nav>
          <div className="mnav__foot mono">{today}</div>
        </div>
      )}
    </header>
  );
}
