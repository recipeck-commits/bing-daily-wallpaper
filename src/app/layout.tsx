import type { Metadata, Viewport } from "next";
import "./globals.css";
import { getSettings } from "@/lib/settings";
import { getToday } from "@/lib/queries";
import { srcSet, fallbackSrc } from "@/lib/media";

export async function generateMetadata(): Promise<Metadata> {
  const s = getSettings();
  const site = s.site_title || "今日之图";
  const desc = s.site_desc || "";
  const today = getToday();
  const og = today ? [fallbackSrc(today)] : [];
  return {
    title: { default: `${site} · ${s.site_subtitle || "必应每日壁纸"}`, template: `%s · ${site}` },
    description: desc,
    applicationName: site,
    openGraph: {
      title: `${site} · ${s.site_subtitle || ""}`,
      description: desc,
      type: "website",
      images: og,
      locale: "zh_CN",
    },
    twitter: { card: "summary_large_image", images: og },
    robots: { index: true, follow: true },
  };
}

export const viewport: Viewport = {
  themeColor: "#08090b",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
