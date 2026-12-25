/**
 * 农历 / 二十四节气 / 节假日，全部本地计算，不依赖外部接口。
 *
 * - 节气：VSOP87 截断级数求太阳视黄经，反解节气时刻（对照香港天文台 2026 年表，24 项日期全部一致、时刻差 0–1 分钟）。
 * - 农历：Meeus 朔望月公式定朔 + 定气，按「无中气置闰」编号（对照 2024–2031 春节、2025 闰六月、2028 闰五月等均一致）。
 */

const RAD = Math.PI / 180;

const SERIES: number[][][] = [
  [
    [175347046, 0, 0], [3341656, 4.6692568, 6283.07585], [34894, 4.6261, 12566.1517],
    [3497, 2.7441, 5753.3849], [3418, 2.8289, 3.5231], [3136, 3.6277, 77713.7715],
    [2676, 4.4181, 7860.4194], [2343, 6.1352, 3930.2097], [1324, 0.7425, 11506.7698],
    [1273, 2.0371, 529.691], [1199, 1.1096, 1577.3435], [990, 5.233, 5884.927],
    [902, 2.045, 26.298], [857, 3.508, 398.149], [780, 1.179, 5223.694],
    [753, 2.533, 5507.553], [505, 4.583, 18849.228], [492, 4.205, 775.523],
    [357, 2.92, 0.067], [317, 5.849, 11790.629], [284, 1.899, 796.298],
    [271, 0.315, 10977.079], [243, 0.345, 5486.778], [206, 4.806, 2544.314],
    [205, 1.869, 5573.143], [202, 2.458, 6069.777], [156, 0.833, 213.299],
    [132, 3.411, 2942.463], [126, 1.083, 20.775], [115, 0.645, 0.98],
    [103, 0.636, 4694.003], [102, 0.976, 15720.839], [102, 4.267, 7.114],
    [99, 6.21, 2146.17], [98, 0.68, 155.42], [86, 5.98, 161000.69],
    [85, 1.3, 6275.96], [85, 3.67, 71430.7], [80, 1.81, 17260.15],
    [79, 3.04, 12036.46], [75, 1.76, 5088.63], [74, 3.5, 3154.69],
    [74, 4.68, 801.82], [70, 0.83, 9437.76], [62, 3.98, 8827.39],
    [61, 1.82, 7084.9], [57, 2.78, 6286.6], [56, 4.39, 14143.5],
    [56, 3.47, 6279.55], [52, 0.19, 12139.55], [52, 1.33, 1748.02],
    [51, 0.28, 5856.48], [49, 0.49, 1194.45], [41, 5.37, 8429.24],
    [41, 2.4, 19651.05], [39, 6.17, 10447.39], [37, 6.04, 10213.29],
    [37, 2.57, 1059.38], [36, 1.71, 2352.87], [36, 1.78, 6812.77],
    [33, 0.59, 17789.85], [30, 0.44, 83996.85], [30, 2.74, 1349.87],
    [25, 3.16, 4690.48],
  ],
  [
    [628331966747, 0, 0], [206059, 2.678235, 6283.07585], [4303, 2.6351, 12566.1517],
    [425, 1.59, 3.523], [119, 5.796, 26.298], [109, 2.966, 1577.344],
    [93, 2.59, 18849.23], [72, 1.14, 529.69], [68, 1.87, 398.15],
    [67, 4.41, 5507.55], [59, 2.89, 5223.69], [56, 2.17, 155.42],
    [45, 0.4, 796.3], [36, 0.47, 775.52], [29, 2.65, 7.11],
    [21, 5.34, 0.98], [19, 1.85, 5486.78], [19, 4.97, 213.3],
    [17, 2.99, 6275.96], [16, 0.03, 2544.31], [16, 1.43, 2146.17],
    [15, 1.21, 10977.08], [12, 2.83, 1748.02], [12, 3.26, 5088.63],
    [12, 5.27, 1194.45], [12, 2.08, 4694], [11, 0.77, 553.57],
    [10, 1.3, 6286.6], [10, 4.24, 1349.87], [9, 2.7, 242.73],
    [9, 5.64, 951.72], [8, 5.3, 2352.87], [6, 2.65, 9437.76],
    [6, 4.67, 4690.48],
  ],
  [
    [52919, 0, 0], [8720, 1.0721, 6283.0758], [309, 0.867, 12566.152],
    [27, 0.05, 3.52], [16, 5.19, 26.3], [16, 3.68, 155.42],
    [10, 0.76, 18849.23], [9, 2.06, 77713.77], [7, 0.83, 775.52],
    [5, 4.66, 1577.34], [4, 1.03, 7.11], [4, 3.44, 5573.14],
    [3, 5.14, 796.3], [3, 6.05, 5507.55], [3, 1.19, 242.73],
    [3, 6.12, 529.69], [3, 0.31, 398.15], [3, 2.28, 553.57],
    [2, 4.38, 5223.69], [2, 3.75, 0.98],
  ],
  [
    [289, 5.844, 6283.076], [35, 0, 0], [17, 5.49, 12566.15],
    [3, 5.2, 155.42], [1, 4.72, 3.52], [1, 5.3, 18849.23], [1, 5.97, 242.73],
  ],
  [[114, 3.142, 0], [8, 4.13, 6283.08], [1, 3.84, 12566.15]],
  [[1, 3.14, 0]],
];

function seriesSum(terms: number[][], t: number): number {
  let s = 0;
  for (const [a, b, c] of terms) s += a * Math.cos(b + c * t);
  return s;
}

/** 太阳视黄经（度），入参为儒略日 */
function sunLongitude(jd: number): number {
  const t = (jd - 2451545) / 365250;
  let l = 0;
  for (let i = 0; i < SERIES.length; i++) l += seriesSum(SERIES[i], t) * Math.pow(t, i);
  l = ((l / 1e8) * 180) / Math.PI + 180;
  const T = (jd - 2451545) / 36525;
  l += -0.00569 - 0.00478 * Math.sin((125.04 - 1934.136 * T) * RAD); // 光行差 + 章动（简化）
  return ((l % 360) + 360) % 360;
}

const norm180 = (x: number) => (((x % 360) + 540) % 360) - 180;

const TERM_NAMES = [
  "小寒", "大寒", "立春", "雨水", "惊蛰", "春分", "清明", "谷雨",
  "立夏", "小满", "芒种", "夏至", "小暑", "大暑", "立秋", "处暑",
  "白露", "秋分", "寒露", "霜降", "立冬", "小雪", "大雪", "冬至",
];

/** 某年第 idx 个节气的儒略日（idx 0 = 小寒，黄经 285°） */
function termJd(year: number, idx: number): number {
  const target = (285 + idx * 15) % 360;
  let jd = 2451545 + 365.2422 * (year - 2000) + 4.5 + idx * 15.218;
  for (let i = 0; i < 8; i++) {
    jd -= norm180(sunLongitude(jd) - target) / 0.9856473;
  }
  return jd;
}

/** 儒略日 → 北京时间的「日序号」（自 1970-01-01 起的天数） */
const jdToDayNum = (jd: number) => Math.floor(jd - 2440587.5 + 8 / 24);

/** 日序号 → YYYY-MM-DD */
function dayNumToDate(n: number): string {
  return new Date(n * 86400000).toISOString().slice(0, 10);
}

/** YYYY-MM-DD → 日序号 */
export function dateToDayNum(date: string): number {
  return Math.floor(Date.parse(`${date}T00:00:00Z`) / 86400000);
}

/* ---------------- 节气 ---------------- */

const termCache = new Map<number, Map<string, string>>();

function termsOfYear(year: number): Map<string, string> {
  const hit = termCache.get(year);
  if (hit) return hit;
  const map = new Map<string, string>();
  for (let i = 0; i < 24; i++) {
    const date = dayNumToDate(jdToDayNum(termJd(year, i)));
    map.set(date.slice(5), TERM_NAMES[i]);
  }
  termCache.set(year, map);
  return map;
}

/** 某月落在本月的节气（同一个月最多两个） */
export function termsOfMonth(year: number, month: number): { date: string; name: string }[] {
  const mm = String(month).padStart(2, "0");
  const out: { date: string; name: string }[] = [];
  for (const [md, name] of termsOfYear(year)) {
    if (md.startsWith(`${mm}-`)) out.push({ date: `${year}-${md}`, name });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/* ---------------- 朔望 ---------------- */

/** 第 k 个朔的儒略日（Meeus《天文算法》第 49 章） */
function newMoonJd(k: number): number {
  const T = k / 1236.85;
  const jde =
    2451550.09766 + 29.530588861 * k + 0.00015437 * T * T -
    0.000000150 * T ** 3 + 0.00000000073 * T ** 4;
  const E = 1 - 0.002516 * T - 0.0000074 * T * T;
  const M = (2.5534 + 29.1053567 * k - 0.0000014 * T * T - 0.00000011 * T ** 3) * RAD;
  const Mp =
    (201.5643 + 385.81693528 * k + 0.0107582 * T * T + 0.00001238 * T ** 3 - 0.000000058 * T ** 4) *
    RAD;
  const F =
    (160.7108 + 390.67050284 * k - 0.0016118 * T * T - 0.00000227 * T ** 3 + 0.000000011 * T ** 4) *
    RAD;
  const Om = (124.7746 - 1.56375588 * k + 0.0020672 * T * T + 0.00000215 * T ** 3) * RAD;

  let c =
    -0.4072 * Math.sin(Mp) + 0.17241 * E * Math.sin(M) + 0.01608 * Math.sin(2 * Mp) +
    0.01039 * Math.sin(2 * F) + 0.00739 * E * Math.sin(Mp - M) - 0.00514 * E * Math.sin(Mp + M) +
    0.00208 * E * E * Math.sin(2 * M) - 0.00111 * Math.sin(Mp - 2 * F) -
    0.00057 * Math.sin(Mp + 2 * F) + 0.00056 * E * Math.sin(2 * Mp + M) -
    0.00042 * Math.sin(3 * Mp) + 0.00042 * E * Math.sin(M + 2 * F) +
    0.00038 * E * Math.sin(M - 2 * F) - 0.00024 * E * Math.sin(2 * Mp - M) -
    0.00017 * Math.sin(Om) - 0.00007 * Math.sin(Mp + 2 * M) + 0.00004 * Math.sin(2 * Mp - 2 * F) +
    0.00004 * Math.sin(3 * M) + 0.00003 * Math.sin(Mp + M - 2 * F) +
    0.00003 * Math.sin(2 * Mp + 2 * F) - 0.00003 * Math.sin(Mp + M + 2 * F) +
    0.00003 * Math.sin(Mp - M + 2 * F) - 0.00002 * Math.sin(Mp - M - 2 * F) -
    0.00002 * Math.sin(3 * Mp + M) + 0.00002 * Math.sin(4 * Mp);

  const planets: [number, number][] = [
    [299.77 + 0.107408 * k - 0.009173 * T * T, 0.000325],
    [251.88 + 0.016321 * k, 0.000165],
    [251.83 + 26.651886 * k, 0.000164],
    [349.42 + 36.412478 * k, 0.000126],
    [84.66 + 18.206239 * k, 0.00011],
    [141.74 + 53.303771 * k, 0.000062],
    [207.14 + 2.453732 * k, 0.00006],
    [154.84 + 7.30686 * k, 0.000056],
    [34.52 + 27.261239 * k, 0.000047],
    [207.19 + 0.121824 * k, 0.000042],
    [291.34 + 1.844379 * k, 0.00004],
    [161.72 + 24.198154 * k, 0.000037],
    [239.56 + 25.513099 * k, 0.000035],
    [331.55 + 3.592518 * k, 0.000023],
  ];
  for (const [deg, amp] of planets) c += amp * Math.sin(deg * RAD);
  return jde + c;
}

/* ---------------- 农历月 ---------------- */

const MONTH_CN = [
  "正月", "二月", "三月", "四月", "五月", "六月",
  "七月", "八月", "九月", "十月", "冬月", "腊月",
];

const DAY_CN = [
  "初一", "初二", "初三", "初四", "初五", "初六", "初七", "初八", "初九", "初十",
  "十一", "十二", "十三", "十四", "十五", "十六", "十七", "十八", "十九", "二十",
  "廿一", "廿二", "廿三", "廿四", "廿五", "廿六", "廿七", "廿八", "廿九", "三十",
];

const STEMS = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];
const BRANCHES = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];

interface LunarMonth {
  start: number; // 日序号（含）
  end: number; // 日序号（不含）
  num: number; // 1–12
  leap: boolean;
  lunarYear: number; // 该月所属农历年的公历年份（正月初一所在年）
}

const monthTables = new Map<number, LunarMonth[]>();

/** 生成覆盖 centerYear-1 … centerYear+1 的农历月表 */
function monthTable(centerYear: number): LunarMonth[] {
  const hit = monthTables.get(centerYear);
  if (hit) return hit;

  const fromYear = centerYear - 1;
  const toYear = centerYear + 1;

  // 朔
  const kStart = Math.floor((fromYear - 2000) * 12.3685) - 2;
  const kEnd = Math.ceil((toYear - 1999) * 12.3685) + 2;
  const starts: number[] = [];
  for (let k = kStart; k <= kEnd; k++) starts.push(jdToDayNum(newMoonJd(k)));
  const uniq = [...new Set(starts)].sort((a, b) => a - b);

  const months: LunarMonth[] = uniq.map((s, i) => ({
    start: s,
    end: uniq[i + 1] ?? s + 30,
    num: 0,
    leap: false,
    lunarYear: 0,
  }));

  // 中气（节气序列里索引为奇数的都是中气）与冬至
  const zhongQi: number[] = [];
  const wsDays: number[] = [];
  for (let y = fromYear - 1; y <= toYear + 1; y++) {
    for (let idx = 1; idx <= 23; idx += 2) zhongQi.push(jdToDayNum(termJd(y, idx)));
    wsDays.push(jdToDayNum(termJd(y, 23)));
  }
  const hasZhongQi = (m: LunarMonth) => zhongQi.some((d) => d >= m.start && d < m.end);
  const indexOfDay = (d: number) => months.findIndex((m) => d >= m.start && d < m.end);

  const wsIdx = wsDays.map(indexOfDay).filter((i) => i >= 0);

  for (let s = 0; s < wsIdx.length - 1; s++) {
    const a = wsIdx[s];
    const b = wsIdx[s + 1];
    if (b <= a) continue;
    const span = months.slice(a, b);
    // 一回归年里有 13 个月才置闰：取其中第一个没有中气的月为闰月
    const leapPos = span.length === 13 ? span.findIndex((m, i) => i > 0 && !hasZhongQi(m)) : -1;
    for (let i = 0; i < span.length; i++) {
      const m = months[a + i];
      if (i === 0) {
        m.num = 11;
      } else {
        const prev = months[a + i - 1];
        if (i === leapPos) {
          m.num = prev.num;
          m.leap = true;
        } else {
          m.num = prev.num === 12 ? 1 : prev.num + 1;
        }
      }
    }
  }

  // 编号只覆盖「含冬至的月」区间，表首尾可能还有未编号的月：按序列向两端续上
  const firstNumbered = months.findIndex((m) => m.num > 0);
  if (firstNumbered > 0) {
    for (let i = firstNumbered - 1; i >= 0; i--) {
      const next = months[i + 1];
      months[i].num = next.num === 1 ? 12 : next.num - 1;
    }
  }
  for (let i = 0; i < months.length; i++) {
    if (months[i].num > 0) continue;
    const prev = months[i - 1];
    months[i].num = prev && prev.num > 0 ? (prev.num === 12 ? 1 : prev.num + 1) : 1;
  }

  // 农历年份：往前找最近的一个正月初一（num 1 且非闰）
  for (let i = 0; i < months.length; i++) {
    let j = i;
    while (j >= 0 && !(months[j].num === 1 && !months[j].leap)) j--;
    months[i].lunarYear =
      j >= 0
        ? Number(dayNumToDate(months[j].start).slice(0, 4))
        : Number(dayNumToDate(months[i].start).slice(0, 4)) - 1;
  }

  if (monthTables.size > 24) monthTables.clear();
  monthTables.set(centerYear, months);
  return months;
}

interface Lunar {
  monthNum: number;
  monthName: string; // 冬月 / 闰六月
  day: number;
  dayName: string;
  daysInMonth: number;
  text: string; // 冬月廿五
  yearName: string; // 干支，如 丙午
}

function lunarOf(date: string): Lunar {
  const dn = dateToDayNum(date);
  const year = Number(date.slice(0, 4));
  let table = monthTable(year);
  let m = table.find((x) => dn >= x.start && dn < x.end);
  if (!m) {
    table = monthTable(year + 1);
    m = table.find((x) => dn >= x.start && dn < x.end);
  }
  if (!m) {
    table = monthTable(year - 1);
    m = table.find((x) => dn >= x.start && dn < x.end);
  }
  const safe = m ?? { start: dn, end: dn + 30, num: 1, leap: false, lunarYear: year };
  const day = dn - safe.start + 1;
  const daysInMonth = safe.end - safe.start;
  const baseName = MONTH_CN[(safe.num || 1) - 1];
  const monthName = safe.leap ? `闰${baseName}` : baseName;
  const dayName = DAY_CN[Math.min(29, Math.max(0, day - 1))];
  const ganzhi =
    STEMS[((safe.lunarYear - 4) % 10 + 10) % 10] + BRANCHES[((safe.lunarYear - 4) % 12 + 12) % 12];
  return {
    monthNum: safe.num,
    monthName,
    day,
    dayName,
    daysInMonth,
    text: `${monthName}${dayName}`,
    yearName: ganzhi,
  };
}

/* ---------------- 节日 ---------------- */

const SOLAR_FESTIVALS: Record<string, string> = {
  "01-01": "元旦",
  "02-14": "情人节",
  "03-08": "妇女节",
  "03-12": "植树节",
  "05-01": "劳动节",
  "05-04": "青年节",
  "06-01": "儿童节",
  "09-10": "教师节",
  "10-01": "国庆节",
  "12-24": "平安夜",
  "12-25": "圣诞节",
};

const LUNAR_FESTIVALS: Record<string, string> = {
  "1-1": "春节",
  "1-15": "元宵节",
  "2-2": "龙抬头",
  "5-5": "端午节",
  "7-7": "七夕",
  "7-15": "中元节",
  "8-15": "中秋节",
  "9-9": "重阳节",
  "12-8": "腊八节",
  "12-23": "小年",
};

const WEEK_CN = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];

export interface DayInfo {
  date: string;
  day: number;
  month: number;
  year: number;
  weekday: string;
  weekdayIndex: number;
  lunar: string; // 冬月廿五
  lunarMonth: string; // 冬月（含“闰”）
  lunarDay: string; // 廿五
  ganzhi: string; // 丙午
  term: string | null; // 节气
  festivals: string[]; // 节日（含除夕）
}

const dayCache = new Map<string, DayInfo>();

/** 是否是合法的 YYYY-MM-DD */
export function isDateStr(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const t = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === s;
}

/** 某天的农历、节气、节日 */
export function dayInfo(date: string): DayInfo {
  const hit = dayCache.get(date);
  if (hit) return hit;

  const [y, m, d] = date.split("-").map(Number);
  const lunar = lunarOf(date);
  const term = termsOfYear(y).get(date.slice(5)) || null;

  const festivals: string[] = [];
  const solarFest = SOLAR_FESTIVALS[date.slice(5)];
  if (solarFest) festivals.push(solarFest);

  const lunarFest = LUNAR_FESTIVALS[`${lunar.monthNum}-${lunar.day}`];
  if (lunarFest) festivals.push(lunarFest);

  // 除夕：腊月的最后一天
  if (lunar.monthNum === 12 && !lunar.monthName.startsWith("闰") && lunar.day === lunar.daysInMonth) {
    festivals.push("除夕");
  }

  const weekdayIndex = new Date(`${date}T00:00:00Z`).getUTCDay();
  const info: DayInfo = {
    date,
    day: d,
    month: m,
    year: y,
    weekdayIndex,
    weekday: WEEK_CN[weekdayIndex],
    lunar: lunar.text,
    lunarMonth: lunar.monthName,
    lunarDay: lunar.dayName,
    ganzhi: lunar.yearName,
    term,
    festivals,
  };
  if (dayCache.size > 2000) dayCache.clear();
  dayCache.set(date, info);
  return info;
}
