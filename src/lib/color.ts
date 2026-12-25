/** 颜色工具：从壁纸调色板推导一个可用的强调色 */

function hexToRgb(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  const h = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0");
  return `#${h(r)}${h(g)}${h(b)}`;
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  const l = (max + min) / 2;
  const d = max - min;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  if (d !== 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return [h, s, l];
}

function hslToHex(h: number, s: number, l: number): string {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const hp = h / 60;
  const x = c * (1 - Math.abs((hp % 2) - 1));
  let [r, g, b] = [0, 0, 0];
  if (hp >= 0 && hp < 1) [r, g, b] = [c, x, 0];
  else if (hp < 2) [r, g, b] = [x, c, 0];
  else if (hp < 3) [r, g, b] = [0, c, x];
  else if (hp < 4) [r, g, b] = [0, x, c];
  else if (hp < 5) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  const m = l - c / 2;
  return rgbToHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
}

/**
 * 从调色板挑强调色：优先最饱和的颜色，压到可在深底上阅读的亮度区间。
 * 太灰的图（雪景、雾）回落到暖白，避免页面失去层次。
 */
export function accentFrom(palette: string[] = [], dominant?: string | null): string {
  const colors = [...palette];
  if (dominant) colors.push(dominant);

  let best: { h: number; s: number; l: number } | null = null;
  for (const c of colors) {
    const rgb = hexToRgb(c);
    if (!rgb) continue;
    const [h, s, l] = rgbToHsl(...rgb);
    if (l < 0.12 || l > 0.92) continue;
    if (!best || s > best.s) best = { h, s, l };
  }
  if (!best || best.s < 0.16) return "#E9DFCB"; // 低饱和图回落暖白

  // 提亮/压暗到 0.55~0.72 的亮度，保证在 #0A0B0D 上可读
  const l = Math.min(0.72, Math.max(0.55, best.l));
  const s = Math.min(0.82, Math.max(0.34, best.s));
  return hslToHex(best.h, s, l);
}

/** 取调色板里最暗的一档，用作页面局部底色，让页面跟着图片走 */
export function washFrom(palette: string[] = [], dominant?: string | null): string {
  let darkest: { l: number; hex: string } | null = null;
  for (const c of [...palette, dominant ?? ""]) {
    const rgb = hexToRgb(c);
    if (!rgb) continue;
    const [, , l] = rgbToHsl(...rgb);
    if (!darkest || l < darkest.l) darkest = { l, hex: c };
  }
  if (!darkest) return "#101215";
  const rgb = hexToRgb(darkest.hex)!;
  // 压暗并混入底色，保证是深场
  const mix = (n: number) => n * 0.28 + 6;
  return rgbToHex(mix(rgb[0]), mix(rgb[1]), mix(rgb[2]));
}

/** 根据 hex 亮度决定叠在上面的文字用深色还是浅色 */
export function readableOn(hex: string): "#08090B" | "#F4F1EA" {
  const rgb = hexToRgb(hex);
  if (!rgb) return "#F4F1EA";
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 0.42 ? "#08090B" : "#F4F1EA";
}

export function formatBytes(bytes: number): string {
  if (!bytes) return "—";
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

const WEEK = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"];

export function formatDateCn(date: string): { y: string; m: string; d: string; week: string } {
  const [y, m, d] = date.split("-");
  const dt = new Date(Number(y), Number(m) - 1, Number(d));
  return {
    y,
    m: String(Number(m)),
    d: String(Number(d)),
    week: WEEK[dt.getDay()],
  };
}

export function shortDate(date: string): string {
  const [, m, d] = date.split("-");
  return `${Number(m)}月${Number(d)}日`;
}
