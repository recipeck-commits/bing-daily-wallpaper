import type { Metadata } from "next";
import "./admin.css";

export const metadata: Metadata = {
  title: "后台 · 今日之图",
  robots: { index: false, follow: false },
};

export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return children;
}
