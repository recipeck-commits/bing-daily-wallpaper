import TopBar from "@/components/TopBar";
import SiteFooter from "@/components/SiteFooter";
import SiteBackground from "@/components/SiteBackground";
import { getSettings } from "@/lib/settings";
import { resolveBackground } from "@/lib/background";

export const dynamic = "force-dynamic";

const WEEK = ["日", "一", "二", "三", "四", "五", "六"];

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  const s = getSettings();
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  const today = `${now.getFullYear()}.${pad(now.getMonth() + 1)}.${pad(now.getDate())} 周${WEEK[now.getDay()]}`;
  const bg = resolveBackground(s);
  return (
    <>
      {bg ? <SiteBackground bg={bg} /> : null}
      <TopBar
        site={s.site_title || "今日之图"}
        today={today}
        weatherCity={s.weather_city || "温州"}
        weatherOn={(s.weather_enabled ?? "1") === "1"}
      />
      <main>{children}</main>
      <SiteFooter />
    </>
  );
}
