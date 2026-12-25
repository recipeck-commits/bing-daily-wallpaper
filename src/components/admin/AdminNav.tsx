"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type Item = { href: string; label: string; count?: number; min?: string; locked?: boolean };

export default function AdminNav({
  groups,
}: {
  groups: { title: string; items: Item[] }[];
}) {
  const pathname = usePathname();
  const isOn = (href: string) =>
    href === "/admin" ? pathname === "/admin" : pathname.startsWith(href);

  return (
    <>
      {groups.map((g) => (
        <div className="adm__group" key={g.title}>
          <h4>{g.title}</h4>
          <nav className="adm__nav">
            {g.items.map((it) => (
              <Link
                key={it.href}
                href={it.href}
                data-on={isOn(it.href)}
                data-locked={it.locked ? "true" : "false"}
                title={it.locked ? `需要 ${it.min} 权限，当前角色无权访问` : undefined}
              >
                <span>{it.label}</span>
                {typeof it.count === "number" ? <span className="adm__count">{it.count}</span> : null}
                {it.min ? (
                  <span className="arole" style={{ marginLeft: 6 }}>
                    {it.min}
                  </span>
                ) : null}
              </Link>
            ))}
          </nav>
        </div>
      ))}
    </>
  );
}
