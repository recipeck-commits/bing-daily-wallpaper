import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  devIndicators: false,
  serverExternalPackages: ["sharp"],
  experimental: {
    // 后台上传原图（最大 30MB）走 server action，默认 1MB 不够
    serverActions: { bodySizeLimit: "32mb" },
  },
  // 图片由同步管线预先生成多档 WebP，交给浏览器按 srcset 取，不走 Next 图片优化器
  images: { unoptimized: true },
  async headers() {
    // 基础安全响应头：防 MIME 嗅探、防点击劫持、限制跨站 referrer / 设备权限
    const base = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "SAMEORIGIN" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      {
        key: "Permissions-Policy",
        value: "geolocation=(self), camera=(), microphone=(), payment=()",
      },
    ];
    return [
      { source: "/:path*", headers: base },
      {
        // 后台与登录页不进缓存、不进搜索引擎
        source: "/admin/:path*",
        headers: [
          { key: "Cache-Control", value: "no-store, max-age=0" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
      {
        source: "/media/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
        ],
      },
    ];
  },
};

export default nextConfig;
