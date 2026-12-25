import Link from "next/link";
import type { Metadata } from "next";
import { listTags } from "@/lib/queries";
import { Icon } from "@/components/Icons";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "标签",
  description: "按国家、地区与主题浏览必应每日壁纸。",
};

export default function TagsPage() {
  const tags = listTags();
  return (
    <div className="wrap">
      <div className="pagehead">
        <span className="pagehead__kicker mono">Tags — 按地方找</span>
        <h1 className="pagehead__title">标签</h1>
        <p className="pagehead__lede">
          每张壁纸的拍摄国家会自动成为一个标签。共 {tags.length} 个，按收录数量排序。
        </p>
      </div>

      <div className="taglist">
        {tags.map((t, i) => (
          <Link key={t.id} href={`/tags/${t.slug}`} className="tagrow">
            <span className="tagrow__idx mono">{String(i + 1).padStart(2, "0")}</span>
            <span className="tagrow__name">{t.name}</span>
            <span className="tagrow__count mono">{t.count} 张</span>
            <Icon name="arrowUpRight" size={16} className="tagrow__arrow" />
          </Link>
        ))}
        {tags.length === 0 && (
          <div className="empty" style={{ marginTop: 20 }}>
            <h3>还没有标签</h3>
            <p>同步壁纸后，国家会自动成为标签。</p>
          </div>
        )}
      </div>
      <div style={{ height: "clamp(40px,6vw,80px)" }} />
    </div>
  );
}
