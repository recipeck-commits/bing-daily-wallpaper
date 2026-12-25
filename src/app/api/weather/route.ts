import { NextResponse } from "next/server";
import { getSetting } from "@/lib/settings";

export const dynamic = "force-dynamic";

/**
 * 天气代理：数据来自中国气象局 weather.cma.cn（国内直连，无需 key）。
 * 站点表来自 /api/map/weather/1（全国 2400+ 站点，含经纬度），缓存半小时。
 * 这样「访客坐标 → 最近站点」完全在服务端算，不依赖境外接口。
 */

type Station = { id: string; name: string; lat: number; lon: number; region: string };

type Payload = {
  ok: true;
  place: string;
  region?: string;
  temp: number;
  feels: number;
  text: string;
  tmax: number | null;
  tmin: number | null;
  humidity: number | null;
  wind: number | null;
  windText?: string;
  station: string;
  source: "geo" | "ip" | "default";
};

const UA = { "user-agent": "Mozilla/5.0 (compatible; bing-wallpaper/1.1)", referer: "https://weather.cma.cn/" };

let stationCache: { at: number; list: Station[] } | null = null;
const STATION_TTL = 30 * 60 * 1000;

const weatherCache = new Map<string, { at: number; data: Payload }>();
const TTL = 10 * 60 * 1000;

async function getJson(url: string, ms = 6000) {
  const r = await fetch(url, { signal: AbortSignal.timeout(ms), headers: UA, cache: "no-store" });
  if (!r.ok) throw new Error(`upstream ${r.status}`);
  return r.json();
}

/** 全国站点表：[id, name, 国家, ?, lat, lon, ?, 天气, ?, 风向, 风力, ?, ...] */
async function stations(): Promise<Station[]> {
  if (stationCache && Date.now() - stationCache.at < STATION_TTL) return stationCache.list;
  const j = await getJson("https://weather.cma.cn/api/map/weather/1", 12000);
  const rows: any[] = Array.isArray(j?.data?.city) ? j.data.city : [];
  const list: Station[] = [];
  for (const r of rows) {
    const id = String(r?.[0] ?? "");
    const name = String(r?.[1] ?? "").trim();
    const lat = Number(r?.[4]);
    const lon = Number(r?.[5]);
    const prov = String(r?.[2] ?? "").trim();
    if (!id || !name || !Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    list.push({ id, name, lat, lon, region: prov });
  }
  if (list.length) stationCache = { at: Date.now(), list };
  return list;
}

function dist2(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  // 小范围内用等距近似足够：纬度 1° ≈ 111km，经度按纬度收缩
  const dLat = (a.lat - b.lat) * 111;
  const dLon = (a.lon - b.lon) * 111 * Math.cos((((a.lat + b.lat) / 2) * Math.PI) / 180);
  return dLat * dLat + dLon * dLon;
}

/** 直辖市站点：城市站比区县站更符合直觉（例如「北京」而不是「朝阳」） */
const MUNI: { id: string; name: string; lat: number; lon: number }[] = [
  { id: "54511", name: "北京", lat: 39.93, lon: 116.28 },
  { id: "58367", name: "上海", lat: 31.17, lon: 121.43 },
  { id: "54527", name: "天津", lat: 39.1, lon: 117.17 },
  { id: "57516", name: "重庆", lat: 29.56, lon: 106.55 },
];

function nearest(list: Station[], lat: number, lon: number) {
  const m = MUNI.find((s) => dist2({ lat, lon }, s) < 30 * 30);
  if (m) {
    const hit = list.find((s) => s.id === m.id);
    if (hit) return hit;
  }
  let best = list[0];
  let bd = dist2({ lat, lon }, best);
  for (const s of list) {
    const d = dist2({ lat, lon }, s);
    if (d < bd) {
      bd = d;
      best = s;
    }
  }
  return best;
}

function byName(list: Station[], keyword: string) {
  const k = keyword.trim();
  if (!k) return null;
  return (
    list.find((s) => s.name === k) ||
    list.find((s) => s.name.startsWith(k) || k.startsWith(s.name)) ||
    list.find((s) => s.name.includes(k)) ||
    null
  );
}

export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  const lat0 = Number(sp.get("lat"));
  const lon0 = Number(sp.get("lon"));
  const placeIn = (sp.get("place") || "").trim();

  const hasCoords = Number.isFinite(lat0) && Number.isFinite(lon0) && lat0 !== 0 && lon0 !== 0;
  const source: Payload["source"] = !hasCoords ? "default" : placeIn && placeIn !== "当前位置" ? "ip" : "geo";

  try {
    const list = await stations();
    let st: Station | null = null;

    if (hasCoords) {
      st = nearest(list, lat0, lon0);
    } else {
      const city = (getSetting("weather_city", "温州") || "温州").trim();
      st = byName(list, city) || byName(list, "温州") || nearest(list, 28.03, 120.66);
    }
    if (!st) throw new Error("no-station");

    const key = st.id;
    const hit = weatherCache.get(key);
    if (hit && Date.now() - hit.at < TTL) {
      return NextResponse.json({ ...hit.data, source }, { headers: { "cache-control": "public, max-age=600" } });
    }

    const [nowRes, dayRes] = await Promise.allSettled([
      getJson(`https://weather.cma.cn/api/now/${st.id}`, 6000),
      getJson(`https://weather.cma.cn/api/weather/view?stationid=${st.id}`, 6000),
    ]);

    const nowData = nowRes.status === "fulfilled" ? nowRes.value?.data : null;
    const dayData = dayRes.status === "fulfilled" ? dayRes.value?.data : null;
    if (!nowData?.now && !dayData?.daily) throw new Error("upstream empty");

    const now = nowData?.now ?? {};
    const today = dayData?.daily?.[0] ?? {};
    const locName = String(nowData?.location?.name || dayData?.location?.name || st.name);
    const pathArr = String(nowData?.location?.path || dayData?.location?.path || "").split(",").map((s) => s.trim());
    const region = pathArr.length >= 2 ? `${pathArr[1]} ${pathArr[2] ?? ""}`.trim() : st.region;

    const data: Payload = {
      ok: true,
      place: locName,
      region,
      temp: Math.round(Number(now.temperature ?? today.high ?? 0)),
      feels: Math.round(Number(now.feelst ?? now.temperature ?? 0)),
      text: String(today.dayText || "").trim() || "—",
      tmax: today.high != null ? Math.round(Number(today.high)) : null,
      tmin: today.low != null ? Math.round(Number(today.low)) : null,
      humidity: now.humidity != null ? Math.round(Number(now.humidity)) : null,
      wind: now.windSpeed != null ? Math.round(Number(now.windSpeed) * 3.6) : null,
      windText: [now.windDirection, now.windScale].filter(Boolean).join(" ") || undefined,
      station: st.id,
      source,
    };
    weatherCache.set(key, { at: Date.now(), data });
    return NextResponse.json(data, { headers: { "cache-control": "public, max-age=600" } });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: String((err as Error)?.message || err) },
      { status: 200, headers: { "cache-control": "no-store" } },
    );
  }
}
