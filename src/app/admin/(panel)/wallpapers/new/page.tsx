import Link from "next/link";
import AdminTop from "@/components/admin/AdminTop";
import { getCurrentUser } from "@/lib/auth";
import FlashBar from "@/components/admin/FlashBar";
import { Submit } from "@/components/admin/Submit";
import { isoDate } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { uploadWallpaper, takeFlash } from "../../../actions";

export const dynamic = "force-dynamic";

export default async function NewWallpaperPage() {
  const me = await getCurrentUser();
  const flash = await takeFlash();
  const settings = getSettings();

  return (
    <>
      <AdminTop need="EDITOR" me={me?.role} title="上传新图" sub="自己拍的照片或收藏，也能进同一个画廊">
        <Link href="/admin/wallpapers" className="abtn">
          返回列表
        </Link>
      </AdminTop>

      <div className="admpage">
        <FlashBar flash={flash} />

        <form action={uploadWallpaper} className="acard" style={{ maxWidth: 860 }}>
          <div className="acard__head">
            <h3>图片与信息</h3>
            <span className="muted">上传后自动切三档尺寸</span>
          </div>
          <div className="acard__body">
            <div className="afield">
              <label htmlFor="file">图片文件</label>
              <input id="file" name="file" type="file" accept="image/*" required />
              <span className="hint">
                支持 JPG / PNG / WebP，建议宽度 ≥1920px，单张 ≤30MB。会生成 1920、1280、480 三档
                WebP 与 24px 占位图。
              </span>
            </div>

            <div className="arow--3 arow">
              <div className="afield">
                <label htmlFor="date">日期</label>
                <input id="date" name="date" type="date" defaultValue={isoDate()} required />
              </div>
              <div className="afield">
                <label htmlFor="mkt">地区标记</label>
                <input
                  id="mkt"
                  name="mkt"
                  type="text"
                  defaultValue={settings.default_mkt || "zh-CN"}
                  placeholder="zh-CN"
                />
                <span className="hint">同一天同一地区只能有一张。</span>
              </div>
              <div className="afield">
                <label htmlFor="status">状态</label>
                <select id="status" name="status" defaultValue="PUBLISHED">
                  <option value="PUBLISHED">直接发布</option>
                  <option value="DRAFT">先存草稿</option>
                </select>
              </div>
            </div>

            <div className="arow">
              <div className="afield">
                <label htmlFor="title_zh">中文标题</label>
                <input id="title_zh" name="title_zh" type="text" placeholder="例如：雾中的山谷" />
              </div>
              <div className="afield">
                <label htmlFor="title">原文标题</label>
                <input id="title" name="title" type="text" placeholder="可选" />
              </div>
            </div>

            <div className="arow">
              <div className="afield">
                <label htmlFor="location">拍摄地</label>
                <input id="location" name="location" type="text" placeholder="例如：拉普兰大区" />
              </div>
              <div className="afield">
                <label htmlFor="country">国家 / 地区</label>
                <input id="country" name="country" type="text" placeholder="例如：芬兰" />
              </div>
            </div>

            <div className="afield">
              <label htmlFor="tags">标签</label>
              <input id="tags" name="tags" type="text" placeholder="逗号分隔，例如：森林, 冬季" />
            </div>

            <div className="afield">
              <label htmlFor="description">描述</label>
              <textarea id="description" name="description" placeholder="可选" />
            </div>

            <Submit>上传并生成</Submit>
          </div>
        </form>
      </div>
    </>
  );
}
