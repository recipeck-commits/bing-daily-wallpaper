"use client";

import { useEffect, useState } from "react";

type W = {
  place: string;
  temp: number;
  feels: number;
  text: string;
  tmax: number | null;
  tmin: number | null;
  humidity: number | null;
  wind: number | null;
  windText?: string;
  region?: string;
};

/**
 * 首页左上角天气：优先浏览器定位（需 HTTPS / localhost），
 * 拿不到就用 IP 粗定位，再不行用后台设置的默认城市。
 */
export default function WeatherChip({ city, enabled = true }: { city: string; enabled?: boolean }) {
  const [w, setW] = useState<W | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    let alive = true;

    const load = async (qs: string) => {
      try {
        const r = await fetch(`/api/weather?${qs}`, { signal: AbortSignal.timeout(9000) });
        const j = await r.json();
        if (!alive) return;
        if (j?.ok) setW(j as W);
        else setFailed(true);
      } catch {
        if (alive) setFailed(true);
      }
    };

    // 浏览器定位需要 HTTPS/localhost；内网 http 访问时退到 IP 粗定位（可被墙，逐个试）
    const iPProviders = [
      {
        url: "https://ipwho.is/",
        pick: (j: any) =>
          j?.success && Number.isFinite(Number(j.latitude))
            ? { lat: Number(j.latitude), lon: Number(j.longitude), place: [j.city, j.region].filter(Boolean).join(" · ") }
            : null,
      },
      {
        url: "http://ip-api.com/json/?lang=zh-CN",
        pick: (j: any) =>
          j?.status === "success" && Number.isFinite(Number(j.lat))
            ? { lat: Number(j.lat), lon: Number(j.lon), place: [j.city, j.regionName].filter(Boolean).join(" · ") }
            : null,
      },
    ];

    const viaIp = async () => {
      for (const p of iPProviders) {
        try {
          const r = await fetch(p.url, { signal: AbortSignal.timeout(4000) });
          const hit = p.pick(await r.json());
          if (hit) {
            await load(`lat=${hit.lat}&lon=${hit.lon}&place=${encodeURIComponent(hit.place || "")}`);
            return true;
          }
        } catch {
          /* 换下一个 */
        }
      }
      return false;
    };

    // 内网地址（192.168./10./172.16-31）说明访客就在局域网里，
    // 此时浏览器定位被 http 限制、公网 IP 往往还是运营商出口甚至代理，用后台默认城市更准。
    const isLan =
      typeof location !== "undefined" &&
      (/^192\.168\./.test(location.hostname) ||
        /^10\./.test(location.hostname) ||
        /^172\.(1[6-9]|2\d|3[01])\./.test(location.hostname) ||
        location.hostname === "localhost" ||
        location.hostname === "127.0.0.1");

    (async () => {
      const geo = typeof navigator !== "undefined" && navigator.geolocation;
      if (geo && window.isSecureContext) {
        navigator.geolocation.getCurrentPosition(
          (p) => {
            void load(
              `lat=${p.coords.latitude.toFixed(4)}&lon=${p.coords.longitude.toFixed(4)}&place=${encodeURIComponent("当前位置")}`,
            );
          },
          async () => {
            if (!(await viaIp())) await load("");
          },
          { timeout: 6000, maximumAge: 10 * 60 * 1000, enableHighAccuracy: false },
        );
      } else if (isLan) {
        await load("");
      } else if (!(await viaIp())) {
        await load("");
      }
    })();

    return () => {
      alive = false;
    };
  }, [enabled]);

  if (!enabled || failed) return null;

  return (
    <span
      className="bar__weather"
      title={
        w
          ? `${w.place} · ${w.text} · 体感 ${w.feels}°${w.tmax != null ? ` · 今日 ${w.tmin}°~${w.tmax}°` : ""}${
              w.humidity != null ? ` · 湿度 ${w.humidity}%` : ""
            }${w.windText ? ` · ${w.windText}` : w.wind != null ? ` · 风 ${w.wind}km/h` : ""}`
          : "正在获取天气…"
      }
    >
      {w ? (
        <>
          <span className="bar__weather-place">{w.place}</span>
          <span className="bar__weather-temp">{w.temp}°</span>
          <span className="bar__weather-text">{w.text}</span>
        </>
      ) : (
        <span className="bar__weather-skel" aria-hidden="true" />
      )}
    </span>
  );
}
