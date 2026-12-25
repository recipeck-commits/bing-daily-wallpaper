import Link from "next/link";
import AdminTop from "@/components/admin/AdminTop";
import { getCurrentUser } from "@/lib/auth";
import { statsSummary, topWallpapers, dashboardCounts } from "@/lib/queries";
import { media } from "@/lib/media";
import { formatBytes } from "@/lib/color";

export const dynamic = "force-dynamic";

export default async function StatsPage() {
  const me = await getCurrentUser();
  const s = statsSummary(30);
  const top = topWallpapers(8);
  const c = dashboardCounts();
  const maxV = Math.max(1, ...s.series.map((r: any) => Number(r.views) || 0));

  return (
    <>
      <AdminTop need="EDITOR" me={me?.role} title="数据统计" sub="浏览与下载都来自前台真实点击，不做推测" />
      <div className="admpage">
        <div className="agrid agrid--4">
          <div className="acard astat">
            <div className="astat__k">30 天浏览</div>
            <div className="astat__v">{s.total.views}</div>
          </div>
          <div className="acard astat">
            <div className="astat__k">30 天下载</div>
            <div className="astat__v">{s.total.downloads}</div>
          </div>
          <div className="acard astat">
            <div className="astat__k">转化率</div>
            <div className="astat__v">
              {s.total.views ? `${((s.total.downloads / s.total.views) * 100).toFixed(1)}%` : "—"}
            </div>
            <div className="astat__sub">下载 / 浏览</div>
          </div>
          <div className="acard astat">
            <div className="astat__k">图片占用</div>
            <div className="astat__v">{formatBytes(c.bytes)}</div>
            <div className="astat__sub">不含原图与数据库</div>
          </div>
        </div>

        <div className="acard" style={{ marginTop: 16 }}>
          <div className="acard__head">
            <h3>30 天趋势</h3>
            <span className="muted">悬停看某一天</span>
          </div>
          <div className="acard__body">
            {s.series.length ? (
              <>
                <div className="achart" style={{ height: 180 }}>
                  {s.series.map((r: any) => (
                    <i
                      key={r.date}
                      style={{ height: `${Math.max(2, (Number(r.views) / maxV) * 100)}%` }}
                      title={`${r.date} · 浏览 ${r.views} · 下载 ${r.downloads}`}
                    />
                  ))}
                </div>
                <div className="achart__legend">
                  <span>{s.series[0]?.date}</span>
                  <span className="faint">
                    合计 {s.total.views} 浏览 / {s.total.downloads} 下载
                  </span>
                  <span>{s.series[s.series.length - 1]?.date}</span>
                </div>
              </>
            ) : (
              <div className="aempty">还没有数据。前台被访问后开始累积。</div>
            )}
          </div>
        </div>

        <div className="acard" style={{ marginTop: 16 }}>
          <div className="acard__head">
            <h3>最常被看的几张</h3>
            <span className="muted">按浏览排序</span>
          </div>
          <table className="atable">
            <thead>
              <tr>
                <th className="tight">预览</th>
                <th>标题</th>
                <th className="tight">日期</th>
                <th className="tight">浏览</th>
                <th className="tight">下载</th>
                <th className="tight">下载率</th>
              </tr>
            </thead>
            <tbody>
              {top.length ? (
                top.map((t) => (
                  <tr key={t.id}>
                    <td className="tight">
                      <Link href={`/w/${t.date}`} target="_blank">
                        <img className="athumb athumb--sm" src={media(t.file480, t.updatedAt)} alt="" />
                      </Link>
                    </td>
                    <td>
                      <div className="acell-title">
                        <b>{t.title || "未命名"}</b>
                        <span>{t.location || "—"}</span>
                      </div>
                    </td>
                    <td className="tight mono">{t.date}</td>
                    <td className="tight num">{t.views}</td>
                    <td className="tight num">{t.downloads}</td>
                    <td className="tight num faint">
                      {t.views ? `${((t.downloads / t.views) * 100).toFixed(0)}%` : "—"}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="aempty">
                    暂时没有数据。
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
