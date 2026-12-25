/**
 * 媒体地址工具。
 *
 * 注意 version：/media 是 immutable 长缓存（1 年），所以一旦同一个文件名换了内容
 * （比如历史迁移把图片按新日期改名重排），老访客会一直看到缓存里的旧图。
 * 这里给每个 URL 带上记录自己的 updated_at 指纹，内容一变 URL 就变，缓存自动失效。
 */
export function mediaVersion(v?: string | null): string {
  if (!v) return "";
  const digits = String(v).replace(/\D/g, "");
  if (!digits) return "";
  return digits.slice(-14);
}

export function media(path?: string | null, version?: string | null): string {
  if (!path) return "";
  const url =
    "/media/" +
    path
      .split("/")
      .filter(Boolean)
      .map((s) => encodeURIComponent(s))
      .join("/");
  const v = mediaVersion(version);
  return v ? `${url}?v=${v}` : url;
}

export interface SrcLike {
  file480?: string | null;
  file1280?: string | null;
  file1920?: string | null;
  updatedAt?: string | null;
}

export function srcSet(wp: SrcLike): string {
  const v = wp.updatedAt;
  const out: string[] = [];
  if (wp.file480) out.push(`${media(wp.file480, v)} 480w`);
  if (wp.file1280) out.push(`${media(wp.file1280, v)} 1280w`);
  if (wp.file1920) out.push(`${media(wp.file1920, v)} 1920w`);
  return out.join(", ");
}

export function fallbackSrc(wp: SrcLike): string {
  return media(wp.file1280 || wp.file1920 || wp.file480, wp.updatedAt);
}

/** 列表/日历缩略图：优先 480，没有就退到更大的那档 */
export function thumb(wp: SrcLike): string {
  return media(wp.file480 || wp.file1280 || wp.file1920, wp.updatedAt);
}

/** 大图：优先 1920，没有就退到 1280 / 480 */
export function bigSrc(wp: SrcLike): string {
  return media(wp.file1920 || wp.file1280 || wp.file480, wp.updatedAt);
}
