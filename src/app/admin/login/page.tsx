import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { getCurrentUser } from "@/lib/auth";
import { getToday } from "@/lib/queries";
import { media } from "@/lib/media";
import LoginForm from "./LoginForm";

export const metadata: Metadata = { title: "登录 · 今日之图后台" };
export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ changed?: string }>;
}) {
  const user = await getCurrentUser();
  if (user) redirect("/admin");
  const { changed } = await searchParams;
  const today = getToday();

  return (
    <div className="adm alogin" style={{ gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)" }}>
      <aside className="alogin__art">
        {today ? (
          <img
            src={media(today.file1920 || today.file1280 || today.file480)}
            alt={today.title || "今日壁纸"}
          />
        ) : null}
        <figcaption>
          {today ? `${today.date} · ${today.location || today.country || ""}` : "必应每日壁纸"}
        </figcaption>
      </aside>

      <div className="alogin__form">
        <div className="alogin__mark">今日之图 · 内容后台</div>
        <h1>登录</h1>
        <p className="sub">
          {changed ? "密码已更新，请用新密码登录。" : "管理每天的一张壁纸、归档与对外接口。"}
        </p>
        <LoginForm />
      </div>
    </div>
  );
}
