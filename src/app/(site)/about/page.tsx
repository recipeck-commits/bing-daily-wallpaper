import type { Metadata } from "next";
import Link from "next/link";
import { getSettings } from "@/lib/settings";
import { listYears, listTags } from "@/lib/queries";
import Prose from "@/components/Prose";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "关于" };

/** 正文里可用的占位符，保存时不用管，渲染时替换成实时数据 */
function withVars(body: string, vars: Record<string, string>) {
  return body.replace(/\{([a-z_]+)\}/g, (all, name: string) => vars[name] ?? all);
}

export default function AboutPage() {
  const s = getSettings();
  const years = listYears();
  const tags = listTags();
  const total = years.reduce((a, y) => a + y.count, 0);
  const span =
    years.length > 1 ? `${years[years.length - 1].year} — ${years[0].year}` : years[0]?.year ?? "—";

  const body = withVars(s.about_body || "", {
    total: String(total),
    tags: String(tags.length),
    span,
    site_title: s.site_title || "今日之图",
    site_subtitle: s.site_subtitle || "",
    site_desc: s.site_desc || "",
  });

  return (
    <div className="wrap">
      <div className="pagehead">
        <span className="pagehead__kicker mono">{s.about_kicker || "About"}</span>
        <h1 className="pagehead__title">{s.about_title || "关于这个站"}</h1>
        <p className="pagehead__lede">{s.about_lede || s.site_desc}</p>
      </div>

      <div className="prose">
        <Prose text={body} />

        <div style={{ display: "flex", gap: 10, marginTop: 34, flexWrap: "wrap" }}>
          <Link className="btn btn--solid" href="/archive">
            去归档看看
          </Link>
          <Link className="btn" href="/developers">
            开放接口
          </Link>
        </div>
      </div>
      <div style={{ height: "clamp(40px,6vw,80px)" }} />
    </div>
  );
}
