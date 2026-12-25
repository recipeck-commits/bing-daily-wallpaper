import Link from "next/link";

export default function NotFound() {
  return (
    <div
      style={{
        minHeight: "100svh",
        display: "grid",
        placeItems: "center",
        textAlign: "center",
        padding: 24,
      }}
    >
      <div>
        <div className="mono" style={{ color: "var(--dim)", marginBottom: 18 }}>
          404 — NOT FOUND
        </div>
        <h1
          style={{
            fontFamily: "var(--font-serif)",
            fontSize: "clamp(40px, 8vw, 96px)",
            margin: "0 0 18px",
            lineHeight: 1,
          }}
        >
          这一页没有图
        </h1>
        <p style={{ color: "var(--muted)", marginBottom: 28 }}>
          可能是日期不对，或者那天的壁纸还没同步进来。
        </p>
        <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
          <Link className="btn btn--solid" href="/">
            回到今天
          </Link>
          <Link className="btn" href="/archive">
            翻归档
          </Link>
          <Link className="btn" href="/calendar">
            看日历
          </Link>
        </div>
      </div>
    </div>
  );
}
