import { redirect } from "next/navigation";
import AdminTop from "@/components/admin/AdminTop";
import FlashBar from "@/components/admin/FlashBar";
import { Submit } from "@/components/admin/Submit";
import { getCurrentUser, can } from "@/lib/auth";
import { NoAccess } from "@/components/admin/RoleGate";
import { getSettings } from "@/lib/settings";
import { backupNow, deleteBackup, saveSiteSettings, takeFlash } from "../../actions";
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR } from "@/lib/db";

export const dynamic = "force-dynamic";

function backups() {
  const dir = path.join(DATA_DIR, "backups");
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".db"))
    .map((name) => {
      const st = fs.statSync(path.join(dir, name));
      return { name, size: st.size, mtime: st.mtime.toISOString() };
    })
    .sort((a, b) => (a.mtime < b.mtime ? 1 : -1))
    .slice(0, 12);
}

export default async function SettingsPage() {
  const me = await getCurrentUser();
  if (!me) redirect("/admin/login");
  if (!can(me.role, "OWNER")) return <NoAccess need="OWNER" role={me.role} />;

  const s = getSettings();
  const flash = await takeFlash();
  const list = backups();

  return (
    <>
      <AdminTop need="OWNER" me={me?.role} title="站点设置" sub="改完立刻对前台生效" />
      <div className="admpage">
        <FlashBar flash={flash} />

        <div className="agrid agrid--main">
          <form action={saveSiteSettings} className="acard">
            <div className="acard__head">
              <h3>站点信息</h3>
            </div>
            <div className="acard__body">
              <div className="arow">
                <div className="afield">
                  <label htmlFor="site_title">站点名</label>
                  <input id="site_title" name="site_title" type="text" defaultValue={s.site_title} />
                </div>
                <div className="afield">
                  <label htmlFor="default_mkt">默认地区</label>
                  <input id="default_mkt" name="default_mkt" type="text" defaultValue={s.default_mkt} />
                </div>
              </div>

              <div className="afield">
                <label htmlFor="site_subtitle">副标题</label>
                <input id="site_subtitle" name="site_subtitle" type="text" defaultValue={s.site_subtitle} />
              </div>

              <div className="afield">
                <label htmlFor="site_desc">站点描述（SEO）</label>
                <textarea id="site_desc" name="site_desc" defaultValue={s.site_desc} />
              </div>

              <div className="arow">
                <div className="afield">
                  <label htmlFor="page_size">归档每页数量</label>
                  <input
                    id="page_size"
                    name="page_size"
                    type="number"
                    min={6}
                    max={96}
                    defaultValue={s.page_size}
                  />
                </div>
                <div className="afield">
                  <label htmlFor="site_icp">备案号（可空）</label>
                  <input id="site_icp" name="site_icp" type="text" defaultValue={s.site_icp} />
                </div>
              </div>

              <div className="afield">
                <label htmlFor="footer_note">页脚说明</label>
                <input id="footer_note" name="footer_note" type="text" defaultValue={s.footer_note} />
              </div>

              <label className="acheck" style={{ marginBottom: 12 }}>
                <input type="checkbox" name="public_api" defaultChecked={s.public_api === "1"} />
                开放只读 API（不需要密钥即可读列表）
              </label>
              <label className="acheck" style={{ marginBottom: 18 }}>
                <input type="checkbox" name="watermark" defaultChecked={s.watermark === "1"} />
                下载时加水印（当前版本仅记录开关，未实装）
              </label>

              <h3 className="asep">网站背景</h3>
              <p className="muted" style={{ fontSize: 12.5, marginTop: -4 }}>
                全站背景层在内容之下、卡片之上留白处透出，默认用当天「今日一张」。
              </p>

              <div className="arow">
                <div className="afield">
                  <label htmlFor="bg_mode">背景来源</label>
                  <select id="bg_mode" name="bg_mode" defaultValue={s.bg_mode || "today"}>
                    <option value="today">今日一张（自动跟随）</option>
                    <option value="wallpaper">指定某天的壁纸</option>
                    <option value="color">纯色</option>
                    <option value="none">关闭背景</option>
                  </select>
                </div>
                <div className="afield">
                  <label htmlFor="bg_date">指定日期（选「指定某天」时生效）</label>
                  <input id="bg_date" name="bg_date" type="date" defaultValue={s.bg_date} />
                </div>
              </div>

              <div className="arow arow--3">
                <div className="afield">
                  <label htmlFor="bg_blur">模糊（px）</label>
                  <input
                    id="bg_blur"
                    name="bg_blur"
                    type="number"
                    min={0}
                    max={60}
                    defaultValue={s.bg_blur || "22"}
                  />
                </div>
                <div className="afield">
                  <label htmlFor="bg_dim">压暗（0-95）</label>
                  <input
                    id="bg_dim"
                    name="bg_dim"
                    type="number"
                    min={0}
                    max={95}
                    defaultValue={s.bg_dim || "75"}
                  />
                </div>
                <div className="afield">
                  <label htmlFor="bg_color">纯色底</label>
                  <input
                    id="bg_color"
                    name="bg_color"
                    type="color"
                    defaultValue={s.bg_color || "#08090B"}
                    style={{ height: 38, padding: 3 }}
                  />
                </div>
              </div>

              <label className="acheck" style={{ marginBottom: 18 }}>
                <input type="checkbox" name="bg_fixed" defaultChecked={(s.bg_fixed ?? "1") === "1"} />
                背景固定（滚动时图片不动）
              </label>

              <h3 className="asep">首页天气</h3>
              <div className="arow">
                <div className="afield">
                  <label htmlFor="weather_city">默认城市（定位失败时用）</label>
                  <input
                    id="weather_city"
                    name="weather_city"
                    type="text"
                    defaultValue={s.weather_city || "温州"}
                  />
                </div>
                <div className="afield">
                  <label>显示开关</label>
                  <label className="acheck" style={{ marginTop: 6 }}>
                    <input
                      type="checkbox"
                      name="weather_enabled"
                      defaultChecked={(s.weather_enabled ?? "1") === "1"}
                    />
                    在首页左上角显示实时天气
                  </label>
                </div>
              </div>

              <Submit>保存设置</Submit>
            </div>
          </form>

          <div className="astack" style={{ gap: 16 }}>
            <form action={backupNow} className="acard">
              <div className="acard__head">
                <h3>备份</h3>
                <span className="muted">只备份数据库</span>
              </div>
              <div className="acard__body">
                <p className="muted" style={{ fontSize: 12.5, marginTop: 0 }}>
                  用 SQLite 的 VACUUM INTO 生成一份完整快照，落在 <code>data/backups/</code>。
                  图片本身在 <code>data/images</code>，需要时直接整目录拷走。
                </p>
                <Submit>立即备份</Submit>
              </div>
            </form>

            <div className="acard">
              <div className="acard__head">
                <h3>最近的备份</h3>
                <span className="muted">{list.length} 份</span>
              </div>
              <table className="atable">
                <tbody>
                  {list.length ? (
                    list.map((b) => (
                      <tr key={b.name}>
                        <td className="mono" style={{ fontSize: 12 }}>
                          {b.name}
                        </td>
                        <td className="tight faint mono">{(b.size / 1024 / 1024).toFixed(2)}MB</td>
                        <td className="tight">
                          <form action={deleteBackup}>
                            <input type="hidden" name="name" value={b.name} />
                            <Submit variant="ghost" className="abtn--sm" confirm="删除这份备份？">
                              删除
                            </Submit>
                          </form>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td className="aempty">还没有备份。</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
