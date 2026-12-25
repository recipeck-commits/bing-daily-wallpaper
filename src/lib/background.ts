import { getSetting, type Settings } from "./settings";
import { getToday, getWallpaperByDate } from "./queries";
import { media } from "./media";

export interface Background {
  kind: "image" | "color";
  src?: string;
  color?: string;
  blur: number;
  dim: number;
  fixed: boolean;
}

/** 依据站点设置解析背景：默认用「今日一张」的图片 */
export function resolveBackground(s?: Settings): Background | null {
  const st = s ?? {};
  const val = (k: string, fb: string) => (st[k] ?? getSetting(k, fb));

  const mode = val("bg_mode", "today");
  if (mode === "none") return null;

  const blur = Math.max(0, Math.min(60, Number(val("bg_blur", "14")) || 0));
  const dim = Math.max(0, Math.min(95, Number(val("bg_dim", "55")) || 0));
  const fixed = val("bg_fixed", "1") === "1";

  if (mode === "color") {
    return { kind: "color", color: val("bg_color", "#08090B") || "#08090B", blur, dim, fixed };
  }

  let wp = null;
  if (mode === "wallpaper") {
    const d = val("bg_date", "");
    wp = d ? getWallpaperByDate(d) : null;
  }
  if (!wp) wp = getToday();

  if (!wp) return { kind: "color", color: val("bg_color", "#08090B") || "#08090B", blur, dim, fixed };
  return {
    kind: "image",
    src: media(wp.file1920 || wp.file1280 || wp.file480),
    blur,
    dim,
    fixed,
  };
}
