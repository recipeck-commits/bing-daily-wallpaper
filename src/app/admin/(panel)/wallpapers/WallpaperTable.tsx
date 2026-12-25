"use client";

import Link from "next/link";
import { useState } from "react";
import { Submit } from "@/components/admin/Submit";
import { bulkWallpapers } from "@/app/admin/actions";

export interface Row {
  id: string;
  date: string;
  mkt: string;
  title: string;
  place: string;
  thumb: string;
  status: string;
  featured: number;
  views: number;
  downloads: number;
}

const statusText: Record<string, string> = {
  PUBLISHED: "已发布",
  DRAFT: "草稿",
  ARCHIVED: "已归档",
};

export default function WallpaperTable({
  items,
  canDelete,
}: {
  items: Row[];
  canDelete: boolean;
}) {
  const [picked, setPicked] = useState<string[]>([]);
  const allOn = picked.length > 0 && picked.length === items.length;

  const toggle = (id: string) =>
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  if (!items.length) {
    return <div className="aempty">没有符合条件的壁纸。</div>;
  }

  return (
    <form action={bulkWallpapers}>
      {picked.map((id) => (
        <input key={id} type="hidden" name="ids" value={id} />
      ))}

      <div className="abar" style={{ borderRadius: 0, borderBottom: "1px solid var(--a-line)" }}>
        <span className="abfield" style={{ color: "var(--a-ink)" }}>
          已选 <b className="mono">{picked.length}</b> / {items.length}
        </span>
        <select name="op" defaultValue="publish" aria-label="批量操作">
          <option value="publish">发布</option>
          <option value="draft">转为草稿</option>
          <option value="archive">归档</option>
          <option value="feature">设为精选</option>
          <option value="unfeature">取消精选</option>
          {canDelete ? <option value="delete">删除（含图片文件）</option> : null}
        </select>
        <Submit
          className="abtn--sm"
          confirm={canDelete ? "删除会同时删掉磁盘上的图片文件，确定吗？" : undefined}
        >
          执行
        </Submit>
        {picked.length ? (
          <button type="button" className="abtn abtn--ghost abtn--sm" onClick={() => setPicked([])}>
            清空选择
          </button>
        ) : null}
      </div>

      <table className="atable">
        <thead>
          <tr>
            <th className="tight">
              <input
                type="checkbox"
                checked={allOn}
                onChange={() => setPicked(allOn ? [] : items.map((i) => i.id))}
                aria-label="全选"
              />
            </th>
            <th className="tight">预览</th>
            <th>标题</th>
            <th className="tight">日期</th>
            <th className="tight">状态</th>
            <th className="tight">浏览</th>
            <th className="tight">下载</th>
            <th className="tight" />
          </tr>
        </thead>
        <tbody>
          {items.map((it) => {
            const on = picked.includes(it.id);
            return (
              <tr key={it.id} style={on ? { background: "#fbf7f3" } : undefined}>
                <td className="tight">
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={() => toggle(it.id)}
                    aria-label={`选择 ${it.title}`}
                  />
                </td>
                <td className="tight">
                  <Link href={`/admin/wallpapers/${it.id}`}>
                    <img className="athumb--sm athumb" src={it.thumb} alt="" loading="lazy" />
                  </Link>
                </td>
                <td>
                  <Link href={`/admin/wallpapers/${it.id}`} className="acell-title" style={{ color: "inherit" }}>
                    <b>
                      {it.featured ? <span style={{ color: "#b07a15" }}>★ </span> : null}
                      {it.title || "未命名"}
                    </b>
                    <span>{it.place || it.mkt}</span>
                  </Link>
                </td>
                <td className="tight mono">{it.date}</td>
                <td className="tight">
                  <span
                    className={`abadge ${
                      it.status === "PUBLISHED"
                        ? "abadge--pub"
                        : it.status === "DRAFT"
                          ? "abadge--draft"
                          : "abadge--arch"
                    }`}
                  >
                    {statusText[it.status] ?? it.status}
                  </span>
                </td>
                <td className="tight num">{it.views}</td>
                <td className="tight num">{it.downloads}</td>
                <td className="tight">
                  <Link href={`/w/${it.date}`} target="_blank" className="abtn abtn--ghost abtn--sm">
                    前台
                  </Link>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </form>
  );
}
