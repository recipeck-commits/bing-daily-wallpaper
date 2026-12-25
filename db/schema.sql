-- 必应每日壁纸站 · 数据库结构（幂等，可重复执行）

CREATE TABLE IF NOT EXISTS wallpaper (
  id           TEXT PRIMARY KEY,
  date         TEXT NOT NULL,                 -- YYYY-MM-DD
  mkt          TEXT NOT NULL DEFAULT 'zh-CN',
  title        TEXT NOT NULL DEFAULT '',
  title_zh     TEXT,
  location     TEXT,
  country      TEXT,
  description  TEXT,
  copyright    TEXT NOT NULL DEFAULT '',
  copyright_url TEXT,
  urlbase      TEXT,
  file_orig    TEXT,
  file_1920    TEXT,
  file_1280    TEXT,
  file_480     TEXT,
  lqip         TEXT,
  width        INTEGER NOT NULL DEFAULT 0,
  height       INTEGER NOT NULL DEFAULT 0,
  bytes        INTEGER NOT NULL DEFAULT 0,
  dominant     TEXT,
  palette      TEXT,
  status       TEXT NOT NULL DEFAULT 'PUBLISHED',  -- PUBLISHED | DRAFT | ARCHIVED
  featured     INTEGER NOT NULL DEFAULT 0,
  views        INTEGER NOT NULL DEFAULT 0,
  downloads    INTEGER NOT NULL DEFAULT 0,
  source       TEXT NOT NULL DEFAULT 'bing',       -- bing | upload
  created_at   TEXT NOT NULL,
  updated_at   TEXT NOT NULL,
  UNIQUE (date, mkt)
);

CREATE INDEX IF NOT EXISTS idx_wp_status_date ON wallpaper (status, date DESC);
CREATE INDEX IF NOT EXISTS idx_wp_featured ON wallpaper (featured, date DESC);
CREATE INDEX IF NOT EXISTS idx_wp_location ON wallpaper (location);

CREATE TABLE IF NOT EXISTS tag (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL UNIQUE,
  slug       TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS wallpaper_tag (
  wallpaper_id TEXT NOT NULL REFERENCES wallpaper(id) ON DELETE CASCADE,
  tag_id       TEXT NOT NULL REFERENCES tag(id) ON DELETE CASCADE,
  PRIMARY KEY (wallpaper_id, tag_id)
);
CREATE INDEX IF NOT EXISTS idx_wt_tag ON wallpaper_tag (tag_id);

CREATE TABLE IF NOT EXISTS admin_user (
  id            TEXT PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE,
  name          TEXT NOT NULL DEFAULT '',
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'EDITOR',   -- OWNER | ADMIN | EDITOR
  active        INTEGER NOT NULL DEFAULT 1,
  token_version INTEGER NOT NULL DEFAULT 1,
  last_login_at TEXT,
  created_at    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_log (
  id          TEXT PRIMARY KEY,
  actor_id    TEXT,
  actor_name  TEXT NOT NULL DEFAULT '',
  action      TEXT NOT NULL,
  target_type TEXT NOT NULL DEFAULT '',
  target_id   TEXT NOT NULL DEFAULT '',
  meta        TEXT,
  ip          TEXT,
  created_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_log_created ON audit_log (created_at DESC);

CREATE TABLE IF NOT EXISTS api_key (
  id           TEXT PRIMARY KEY,
  name         TEXT NOT NULL,
  prefix       TEXT NOT NULL,
  key_hash     TEXT NOT NULL UNIQUE,
  scopes       TEXT NOT NULL DEFAULT 'read',
  last_used_at TEXT,
  revoked_at   TEXT,
  created_at   TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS daily_stat (
  date      TEXT PRIMARY KEY,
  views     INTEGER NOT NULL DEFAULT 0,
  downloads INTEGER NOT NULL DEFAULT 0,
  visitors  INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS setting (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sync_job (
  id          TEXT PRIMARY KEY,
  started_at  TEXT NOT NULL,
  finished_at TEXT,
  status      TEXT NOT NULL DEFAULT 'RUNNING',  -- RUNNING | DONE | FAILED
  mkt         TEXT NOT NULL DEFAULT '',
  added       INTEGER NOT NULL DEFAULT 0,
  skipped     INTEGER NOT NULL DEFAULT 0,
  range       TEXT,
  error       TEXT
);
CREATE INDEX IF NOT EXISTS idx_sync_started ON sync_job (started_at DESC);

INSERT OR IGNORE INTO setting (key, value) VALUES
  ('site_title',    '今日之图'),
  ('site_subtitle', '必应每日壁纸 · 一天一张，看看这个世界'),
  ('site_desc',     '每天一张必应壁纸，附拍摄地点、色彩与故事。可下载 4K 原图，可按年月归档与日历浏览。'),
  ('site_icp',      ''),
  ('footer_note',   '壁纸版权归原作者所有，仅供个人欣赏与非商业使用。'),
  ('sync_enabled',  '1'),
  ('sync_hour',     '7'),
  ('sync_mkts',     'zh-CN'),
  ('sync_retention','all'),
  ('page_size',     '24'),
  ('public_api',    '1'),
  ('watermark',     '0'),
  ('default_mkt',   'zh-CN'),
  ('bg_mode',       'today'),
  ('bg_date',       ''),
  ('bg_blur',       '22'),
  ('bg_dim',        '75'),
  ('bg_fixed',      '1'),
  ('bg_color',      '#08090B'),
  ('weather_enabled','1'),
  ('weather_city',  '温州'),
  ('about_kicker',  'About'),
  ('about_title',   '关于这个站'),
  ('about_lede',    ''),
  ('about_body',    '## 为什么做这个站
必应每天换一张首页大图，多数人看过就划走了。但每张图都有一个真实的拍摄地：可能是芬兰拉普兰的雪林，也可能是北京颐和园的十七孔桥。这些照片值得被留下来，也值得知道它拍的是哪里。

所以这里做的事很简单：每天把那张图存下来，标上地点、色彩和出处，让它可以按日期翻、按地方找、按心情下。

## 数据与规模
- 已收录 **{total}** 张，时间跨度 {span}
- 覆盖 **{tags}** 个地区标签
- 每张提供 4K 原图与 1920 / 1280 / 480 三档 WebP
- 每日自动同步一次，也支持在后台手动补抓历史

## 版权说明
所有壁纸版权归原作者与版权方所有，本站在每张图详情页标注了原始版权信息与来源链接。图片仅用于个人欣赏与非商业用途，请勿用于商业项目。如需商用，请自行向版权方取得授权。

数据来源于 Bing 每日壁纸公开归档接口，本站与微软无隶属关系。

## 技术说明
站点为自建服务，Next.js + SQLite，图片与数据全部保存在本地磁盘，不依赖任何第三方图床。');
