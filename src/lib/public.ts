import type { Wallpaper } from "./queries";

export function publicShape(wp: Wallpaper) {
  return {
    id: wp.id,
    date: wp.date,
    mkt: wp.mkt,
    title: wp.title,
    titleZh: wp.titleZh,
    location: wp.location,
    country: wp.country,
    description: wp.description,
    width: wp.width,
    height: wp.height,
    bytes: wp.bytes,
    dominant: wp.dominant,
    palette: wp.palette,
    tags: wp.tags.map((t) => ({ name: t.name, slug: t.slug })),
    copyright: wp.copyright,
    copyrightUrl: wp.copyrightUrl,
    views: wp.views,
    downloads: wp.downloads,
    urls: {
      "480": wp.file480 ? `/media/${wp.file480}` : null,
      "1280": wp.file1280 ? `/media/${wp.file1280}` : null,
      "1920": wp.file1920 ? `/media/${wp.file1920}` : null,
      uhd: `/api/download/${wp.id}?size=uhd`,
    },
  };
}
