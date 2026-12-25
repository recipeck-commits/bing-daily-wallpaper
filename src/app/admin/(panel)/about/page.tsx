import { redirect } from "next/navigation";
import AdminTop from "@/components/admin/AdminTop";
import FlashBar from "@/components/admin/FlashBar";
import { Submit } from "@/components/admin/Submit";
import { getSettings } from "@/lib/settings";
import { getCurrentUser, can } from "@/lib/auth";
import { saveAboutPage, takeFlash } from "../../actions";

export const dynamic = "force-dynamic";

const SAMPLE = `## 小标题
一段正文，支持 **加粗**。

- 列表第一项
- 列表第二项

可用占位符：{total} 张、{tags} 个标签、{span} 年份跨度、{site_title}`;

export default async function AboutAdminPage() {
  const me = await getCurrentUser();
  if (!me) redirect("/admin/login");
  const s = getSettings();
  const flash = await takeFlash();

  return (
    <>
      <AdminTop need="EDITOR" me={me?.role} title="关于页" sub="改完立刻在前台 /about 生效">
        <a href="/about" target="_blank" className="abtn">
          看前台 ↗
        </a>
      </AdminTop>

      <div className="admpage">
        <FlashBar flash={flash} />

        <form action={saveAboutPage} className="acard">
          <div className="arow">
            <div className="afield">
              <label htmlFor="about_kicker">页眉小标（英文/编号）</label>
              <input id="about_kicker" name="about_kicker" type="text" defaultValue={s.about_kicker} placeholder="About" />
            </div>
            <div className="afield">
              <label htmlFor="about_title">大标题</label>
              <input id="about_title" name="about_title" type="text" defaultValue={s.about_title} placeholder="关于这个站" />
            </div>
          </div>

          <div className="afield">
            <label htmlFor="about_lede">导语（留空则用站点描述）</label>
            <input id="about_lede" name="about_lede" type="text" defaultValue={s.about_lede} />
          </div>

          <div className="afield">
            <label htmlFor="about_body">正文</label>
            <textarea
              id="about_body"
              name="about_body"
              rows={22}
              defaultValue={s.about_body}
              style={{ fontFamily: "var(--font-mono, ui-monospace, monospace)", fontSize: 13, lineHeight: 1.75 }}
            />
            <p className="muted" style={{ fontSize: 12.5, marginTop: 6 }}>
              写法：<code>## 小标题</code>、<code>- 列表项</code>、空行分段、<code>**加粗**</code>；不支持 HTML。
              占位符会被换成实时数字：<code>{"{total}"}</code> 总数、<code>{"{tags}"}</code> 标签数、
              <code>{"{span}"}</code> 年份跨度、<code>{"{site_title}"}</code> 站点名。
            </p>
          </div>

          <div style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 6 }}>
            <Submit>保存关于页</Submit>
            <span className="muted" style={{ fontSize: 12.5 }}>
              保存后立刻对前台生效，不需要重启。
            </span>
          </div>
        </form>

        <div className="acard" style={{ marginTop: 16 }}>
          <h3 style={{ marginTop: 0 }}>写法示例</h3>
          <pre className="codeblock" style={{ marginBottom: 0 }}>
            {SAMPLE}
          </pre>
        </div>
      </div>
    </>
  );
}
