export function media(path?: string | null): string {
  if (!path) return "";
  return (
    "/media/" +
    path
      .split("/")
      .filter(Boolean)
      .map((s) => encodeURIComponent(s))
      .join("/")
  );
}

export interface SrcLike {
  file480?: string | null;
  file1280?: string | null;
  file1920?: string | null;
}

export function srcSet(wp: SrcLike): string {
  const out: string[] = [];
  if (wp.file480) out.push(`${media(wp.file480)} 480w`);
  if (wp.file1280) out.push(`${media(wp.file1280)} 1280w`);
  if (wp.file1920) out.push(`${media(wp.file1920)} 1920w`);
  return out.join(", ");
}

export function fallbackSrc(wp: SrcLike): string {
  return media(wp.file1280 || wp.file1920 || wp.file480);
}
