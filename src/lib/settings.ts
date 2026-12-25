import { all, one, run } from "./db";

export type Settings = Record<string, string>;

export function getSettings(): Settings {
  const rows = all("SELECT key, value FROM setting");
  const out: Settings = {};
  for (const r of rows) out[String(r.key)] = String(r.value ?? "");
  return out;
}

export function getSetting(key: string, fallback = ""): string {
  const row = one("SELECT value FROM setting WHERE key = ?", key);
  return row ? String(row.value ?? "") : fallback;
}

export function setSetting(key: string, value: string) {
  run(
    "INSERT INTO setting (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    key,
    value,
  );
}

export function setSettings(patch: Record<string, string>) {
  for (const [k, v] of Object.entries(patch)) setSetting(k, String(v));
}
