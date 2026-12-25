import Link from "next/link";
import { getSettings } from "@/lib/settings";

export default function SiteFooter() {
  const s = getSettings();
  return (
    <footer className="foot">
      <div className="wrap">
        <div className="foot__grid">
          <div>
            <div className="foot__brand">{s.site_title}</div>
            <p style={{ maxWidth: "26em", lineHeight: 1.8 }}>
              {s.site_subtitle}
              <br />
              图片来自 Bing 每日壁纸归档，每张附拍摄地与色彩信息，支持 4K 原图下载。
            </p>
          </div>
          <div className="foot__list">
            <span className="mono" style={{ color: "var(--dim)", marginBottom: 4 }}>
              浏览
            </span>
            <Link href="/archive">全部归档</Link>
            <Link href="/calendar">日历视图</Link>
            <Link href="/tags">按标签找</Link>
            <Link href="/developers">开放接口</Link>
          </div>
          <div className="foot__list">
            <span className="mono" style={{ color: "var(--dim)", marginBottom: 4 }}>
              说明
            </span>
            <span>{s.footer_note}</span>
            <a href="https://www.bing.com" target="_blank" rel="noreferrer">
              数据来源 Bing
            </a>
            <Link href="/admin">管理后台</Link>
          </div>
        </div>
        <div className="foot__bottom">
          <span>
            © {new Date().getFullYear()} {s.site_title}
            {s.site_icp ? ` · ${s.site_icp}` : ""}
          </span>
          <span className="mono">BING DAILY WALLPAPER ARCHIVE</span>
        </div>
      </div>
    </footer>
  );
}
