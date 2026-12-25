import Link from "next/link";
import AdminTop from "@/components/admin/AdminTop";
import FlashBar from "@/components/admin/FlashBar";
import { Submit } from "@/components/admin/Submit";
import { listTags } from "@/lib/queries";
import { all } from "@/lib/db";
import { getCurrentUser, can } from "@/lib/auth";
import { deleteTag, mergeTag, renameTag, takeFlash } from "../../actions";

export const dynamic = "force-dynamic";

export default async function TagsPage() {
  const me = await getCurrentUser();
  const tags = listTags();
  const flash = await takeFlash();
  const user = await getCurrentUser();
  const canEdit = !!user && can(user.role, "ADMIN");
  const orphans = all(
    "SELECT t.name FROM tag t LEFT JOIN wallpaper_tag wt ON wt.tag_id = t.id WHERE wt.tag_id IS NULL",
  ).map((r) => String(r.name));

  return (
    <>
      <AdminTop need="EDITOR" me={me?.role} title="标签" sub={`${tags.length} 个标签 · 主要来自必应版权文案里的国家与地区`}>
        <Link href="/tags" target="_blank" className="abtn">
          前台标签页 ↗
        </Link>
      </AdminTop>

      <div className="admpage">
        <FlashBar flash={flash} />

        {orphans.length ? (
          <div className="aflash aflash--ok">
            <b>{orphans.length} 个标签没有任何壁纸</b>
            <span style={{ marginLeft: 8 }}>{orphans.join("、")}</span>
          </div>
        ) : null}

        <div className="acard" style={{ overflow: "hidden" }}>
          <table className="atable">
            <thead>
              <tr>
                <th>名称</th>
                <th className="tight">slug</th>
                <th className="tight">壁纸数</th>
                <th className="tight">改名</th>
                <th className="tight">合并到</th>
                <th className="tight" />
              </tr>
            </thead>
            <tbody>
              {tags.length ? (
                tags.map((t) => (
                  <tr key={t.id}>
                    <td>
                      <Link href={`/tags/${t.slug}`} target="_blank" style={{ fontWeight: 500 }}>
                        {t.name}
                      </Link>
                    </td>
                    <td className="tight mono faint">{t.slug}</td>
                    <td className="tight num">
                      <Link href={`/admin/wallpapers?tag=${t.slug}`}>{t.count}</Link>
                    </td>
                    <td className="tight">
                      {canEdit ? (
                        <form action={renameTag} className="astack--row">
                          <input type="hidden" name="id" value={t.id} />
                          <input
                            name="name"
                            type="text"
                            defaultValue={t.name}
                            style={{ width: 130, height: 27, fontSize: 12 }}
                          />
                          <Submit variant="default" className="abtn--sm">
                            存
                          </Submit>
                        </form>
                      ) : (
                        <span className="faint">—</span>
                      )}
                    </td>
                    <td className="tight">
                      {canEdit && tags.length > 1 ? (
                        <form action={mergeTag} className="astack--row">
                          <input type="hidden" name="from" value={t.id} />
                          <select
                            name="to"
                            defaultValue=""
                            style={{ height: 27, fontSize: 12, width: 120 }}
                          >
                            <option value="">选择…</option>
                            {tags
                              .filter((x) => x.id !== t.id)
                              .map((x) => (
                                <option key={x.id} value={x.name}>
                                  {x.name}
                                </option>
                              ))}
                          </select>
                          <Submit variant="default" className="abtn--sm" confirm={`把「${t.name}」合并进所选标签？`}>
                            合并
                          </Submit>
                        </form>
                      ) : null}
                    </td>
                    <td className="tight">
                      {canEdit ? (
                        <form action={deleteTag}>
                          <input type="hidden" name="id" value={t.id} />
                          <Submit
                            variant="danger"
                            className="abtn--sm"
                            confirm={`删除标签「${t.name}」？壁纸本身不受影响。`}
                          >
                            删除
                          </Submit>
                        </form>
                      ) : null}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="aempty">
                    还没有标签。同步一次会自动建。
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
