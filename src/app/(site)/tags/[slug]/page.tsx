import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { listWallpapers } from "@/lib/queries";
import WallpaperCard from "@/components/WallpaperCard";
import { all } from "@/lib/db";

export const dynamic = "force-dynamic";

// Next 传入的动态段是百分号编码的原始值（中文 slug 会带 %E6…），这里统一解码
function decodeSlug(v: string) {
  try {
    return decodeURIComponent(v);
  } catch {
    return v;
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const slug = decodeSlug((await params).slug);
  const row = all("SELECT name FROM tag WHERE slug = ?", slug)[0];
  return { title: row ? `标签：${row.name}` : "标签" };
}

export default async function TagPage({ params }: { params: Promise<{ slug: string }> }) {
  const raw = (await params).slug;
  const slug = decodeSlug(raw);
  const row =
    all("SELECT id, name, slug FROM tag WHERE slug = ?", slug)[0] ??
    all("SELECT id, name, slug FROM tag WHERE slug = ?", raw)[0];
  if (!row) notFound();
  const { items, total } = listWallpapers({
    status: "PUBLISHED",
    tag: slug,
    limit: 96,
  });

  return (
    <div className="wrap">
      <div className="pagehead">
        <span className="pagehead__kicker mono">Tag</span>
        <h1 className="pagehead__title">{String(row.name)}</h1>
        <p className="pagehead__lede">共 {total} 张壁纸收录在这个标签下。</p>
      </div>
      {items.length === 0 ? (
        <div className="empty">
          <h3>这个标签下暂时没有已发布的壁纸</h3>
        </div>
      ) : (
        <div className="grid grid--4">
          {items.map((wp) => (
            <WallpaperCard key={wp.id} wp={wp} />
          ))}
        </div>
      )}
      <div style={{ height: "clamp(40px,6vw,80px)" }} />
    </div>
  );
}
