import Link from "next/link";
import type { Wallpaper } from "@/lib/queries";
import { media, srcSet, fallbackSrc } from "@/lib/media";
import { formatDateCn } from "@/lib/color";

export default function WallpaperCard({
  wp,
  ratio = "16 / 10",
  showPalette = true,
}: {
  wp: Wallpaper;
  ratio?: string;
  showPalette?: boolean;
}) {
  const d = formatDateCn(wp.date);
  const title = wp.titleZh || wp.title || wp.location || "未命名";
  return (
    <Link href={`/w/${wp.date}`} className="card">
      <div className="card__media" style={{ background: wp.dominant || undefined }}>
        <img
          src={fallbackSrc(wp)}
          srcSet={srcSet(wp)}
          sizes="(max-width: 760px) 50vw, (max-width: 1080px) 33vw, 25vw"
          alt={title}
          loading="lazy"
          decoding="async"
          style={{ aspectRatio: ratio.replace("/", "/") }}
        />
        {showPalette && wp.palette.length > 0 && (
          <div className="card__palette" aria-hidden="true">
            {wp.palette.slice(0, 4).map((c) => (
              <span key={c} className="swatch" style={{ background: c }} />
            ))}
          </div>
        )}
      </div>
      <div className="card__body">
        <span className="card__date mono">
          {d.m}/{d.d}
        </span>
        <span className="card__title">{title}</span>
        {wp.location && <span className="card__place">{wp.location}</span>}
      </div>
    </Link>
  );
}
