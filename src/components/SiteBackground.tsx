import type { Background } from "@/lib/background";

/** 全站背景层：图片 + 模糊 + 暗度蒙层，或纯色 */
export default function SiteBackground({ bg }: { bg: Background }) {
  if (bg.kind === "color") {
    return (
      <div
        className="sitebg"
        aria-hidden="true"
        style={{ background: bg.color || "#08090B" }}
      />
    );
  }
  return (
    <div
      className={bg.fixed ? "sitebg sitebg--fixed" : "sitebg"}
      aria-hidden="true"
      style={{ ["--bg-blur" as string]: `${bg.blur}px`, ["--bg-dim" as string]: String(bg.dim / 100) }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={bg.src} alt="" />
      <span className="sitebg__veil" />
    </div>
  );
}
