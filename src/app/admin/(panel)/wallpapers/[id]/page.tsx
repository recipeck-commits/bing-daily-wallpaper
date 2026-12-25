import Link from "next/link";
import { notFound } from "next/navigation";
import AdminTop from "@/components/admin/AdminTop";
import FlashBar from "@/components/admin/FlashBar";
import { Submit } from "@/components/admin/Submit";
import { getWallpaperById } from "@/lib/queries";
import { getCurrentUser, can } from "@/lib/auth";
import { media, srcSet } from "@/lib/media";
import { formatBytes } from "@/lib/color";
import { one } from "@/lib/db";
import { replaceImage, saveWallpaper, takeFlash, bulkWallpapers } from "../../../actions";

export const dynamic = "force-dynamic";

export default async function EditWallpaperPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const me = await getCurrentUser();
  const { id } = await params;
  const wp = getWallpaperById(id);
  if (!wp) notFound();
  const user = await getCurrentUser();
  const flash = await takeFlash();
  const row = one("SELECT source, created_at, updated_at, urlbase FROM wallpaper WHERE id = ?", id);

  return (
    <>
      <AdminTop need="EDITOR" me={me?.role} title={wp.titleZh || wp.title || "未命名"} sub={`${wp.date} · ${wp.mkt}`}>
        <Link href={`/w/${wp.date}`} target="_blank" className="abtn">
          看前台 ↗
        </Link>
        <Link href="/admin/wallpapers" className="abtn">
          返回列表
        </Link>
      </AdminTop>

      <div className="admpage">
        <FlashBar flash={flash} />

        <div className="aedit">
          <form action={saveWallpaper} className="acard">
            <input type="hidden" name="id" value={wp.id} />
            <div className="acard__head">
              <h3>内容</h3>
              <span className="muted">中文标题优先展示</span>
            </div>
            <div className="acard__body">
              <div className="arow">
                <div className="afield">
                  <label htmlFor="title_zh">中文标题</label>
                  <input id="title_zh" name="title_zh" type="text" defaultValue={wp.titleZh ?? ""} />
                </div>
                <div className="afield">
                  <label htmlFor="title">原文标题（英文）</label>
                  <input id="title" name="title" type="text" defaultValue={wp.title ?? ""} />
                </div>
              </div>

              <div className="arow--3 arow">
                <div className="afield">
                  <label htmlFor="location">拍摄地</label>
                  <input id="location" name="location" type="text" defaultValue={wp.location ?? ""} />
                </div>
                <div className="afield">
                  <label htmlFor="country">国家 / 地区</label>
                  <input id="country" name="country" type="text" defaultValue={wp.country ?? ""} />
                </div>
                <div className="afield">
                  <label htmlFor="status">状态</label>
                  <select id="status" name="status" defaultValue={wp.status}>
                    <option value="PUBLISHED">已发布</option>
                    <option value="DRAFT">草稿</option>
                    <option value="ARCHIVED">已归档</option>
                  </select>
                </div>
              </div>

              <div className="afield">
                <label htmlFor="description">描述 / 文案</label>
                <textarea
                  id="description"
                  name="description"
                  defaultValue={wp.description ?? ""}
                  placeholder="写给这一张的描述，会出现在详情页与分享卡片里。"
                />
              </div>

              <div className="afield">
                <label htmlFor="tags">标签</label>
                <input
                  id="tags"
                  name="tags"
                  type="text"
                  defaultValue={wp.tags.map((t) => t.name).join(", ")}
                  placeholder="用逗号分隔，例如：芬兰, 冬季, 森林"
                />
                <span className="hint">标签自动建库，出现在前台标签页与筛选里。</span>
              </div>

              <div className="arow">
                <div className="afield">
                  <label htmlFor="copyright">版权信息</label>
                  <input
                    id="copyright"
                    name="copyright"
                    type="text"
                    defaultValue={wp.copyright ?? ""}
                  />
                </div>
                <div className="afield">
                  <label htmlFor="copyright_url">版权链接</label>
                  <input
                    id="copyright_url"
                    name="copyright_url"
                    type="text"
                    defaultValue={wp.copyrightUrl ?? ""}
                  />
                </div>
              </div>

              <label className="acheck" style={{ marginBottom: 18 }}>
                <input type="checkbox" name="featured" defaultChecked={!!wp.featured} />
                设为精选（出现在首页「值得再看一遍的几张」）
              </label>

              <div className="astack--row">
                <Submit>保存</Submit>
                <span className="faint" style={{ fontSize: 12 }}>
                  保存后立即对前台生效
                </span>
              </div>
            </div>
          </form>

          <div className="astack" style={{ gap: 16 }}>
            <div className="acard">
              <div className="acard__head">
                <h3>图片</h3>
                <span className="muted">{wp.width}×{wp.height}</span>
              </div>
              <div className="acard__body">
                <div className="apreview">
                  <img
                    src={media(wp.file1280 || wp.file1920, wp.updatedAt)}
                    srcSet={srcSet(wp)}
                    sizes="(max-width: 900px) 100vw, 640px"
                    alt={wp.titleZh || ""}
                  />
                </div>

                <div className="aswatch">
                  {wp.palette.map((c) => (
                    <i key={c} style={{ background: c }} title={c} />
                  ))}
                </div>

                <dl className="ameta" style={{ marginTop: 16 }}>
                  <dt>日期</dt>
                  <dd>{wp.date}</dd>
                  <dt>地区</dt>
                  <dd>{wp.mkt}</dd>
                  <dt>原图</dt>
                  <dd>{wp.bytes ? formatBytes(wp.bytes) : "—"}</dd>
                  <dt>来源</dt>
                  <dd>{wp.source === "upload" ? "后台上传" : "必应每日壁纸"}</dd>
                  <dt>浏览 / 下载</dt>
                  <dd>
                    {wp.views} / {wp.downloads}
                  </dd>
                  <dt>更新</dt>
                  <dd>{String(row?.updated_at ?? "").slice(0, 16).replace("T", " ")}</dd>
                </dl>

                <div className="astack--row" style={{ marginTop: 14 }}>
                  <a href={`/api/download/${wp.id}?size=uhd`} className="abtn abtn--sm">
                    下载原图
                  </a>
                  <Link href={`/api/wallpapers/${wp.date}`} target="_blank" className="abtn abtn--sm">
                    看接口 JSON
                  </Link>
                </div>
              </div>
            </div>

            <form action={replaceImage} className="acard">
              <input type="hidden" name="id" value={wp.id} />
              <div className="acard__head">
                <h3>替换图片</h3>
              </div>
              <div className="acard__body">
                <div className="afield">
                  <label htmlFor="file">选择新图（JPG / PNG / WebP，≤30MB）</label>
                  <input id="file" name="file" type="file" accept="image/*" required />
                  <span className="hint">
                    会自动重新生成 1920 / 1280 / 480 三档 WebP 与调色板，旧文件同时清理。
                  </span>
                </div>
                <Submit variant="default">上传并替换</Submit>
              </div>
            </form>

            {user && can(user.role, "ADMIN") ? (
              <form action={bulkWallpapers} className="acard">
                <input type="hidden" name="ids" value={wp.id} />
                <input type="hidden" name="op" value="delete" />
                <div className="acard__body astack--row" style={{ justifyContent: "space-between" }}>
                  <span className="faint" style={{ fontSize: 12 }}>
                    删除后图片文件一并从磁盘移除，不可恢复。
                  </span>
                  <Submit variant="danger" className="abtn--sm" confirm="确定删除这一张？">
                    删除这张
                  </Submit>
                </div>
              </form>
            ) : null}
          </div>
        </div>
      </div>
    </>
  );
}
