import { all, first, run } from "./db";

export async function getSetting(db: D1Database, key: string): Promise<string | null> {
  const row = await first<{ value: string | null }>(db, "SELECT value FROM AppSetting WHERE key = ?", key);
  return row?.value ?? null;
}
export async function setSetting(db: D1Database, key: string, value: string | null) {
  if (value === null || value === "") return run(db, "DELETE FROM AppSetting WHERE key = ?", key);
  return run(
    db,
    "INSERT INTO AppSetting (key, value, updatedAt) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updatedAt = excluded.updatedAt",
    key, value, new Date().toISOString(),
  );
}
export async function getSettings(db: D1Database, prefix: string) {
  const rows = await all<{ key: string; value: string }>(db, "SELECT key, value FROM AppSetting WHERE key LIKE ?", `${prefix}%`);
  return Object.fromEntries(rows.map((r) => [r.key, r.value]));
}

/** Integrations and the setting keys each one needs. */
export const INTEGRATIONS = {
  claude: { keys: ["anthropic_api_key"], label: "Claude / AI API" },
  higgsfield: { keys: ["higgsfield_api_key", "higgsfield_secret"], label: "Higgsfield" },
  youtube: { keys: ["youtube_api_key"], label: "YouTube Data API" },
  discord: { keys: ["discord_bot_token"], label: "Discord bot" },
  notion: { keys: ["notion_token"], label: "Notion" },
} as const;
export type IntegrationId = keyof typeof INTEGRATIONS;

export async function isConfigured(db: D1Database, id: IntegrationId) {
  for (const k of INTEGRATIONS[id].keys) if (!(await getSetting(db, k))) return false;
  return true;
}
export async function integrationStatus(db: D1Database) {
  const settings = await getSettings(db, "");
  const out: Record<string, { configured: boolean; status: string; lastTested: string | null; error: string | null }> = {};
  for (const [id, def] of Object.entries(INTEGRATIONS)) {
    const configured = def.keys.every((k) => !!settings[k]);
    const meta = settings[`status:${id}`] ? JSON.parse(settings[`status:${id}`]) : {};
    out[id] = {
      configured,
      status: !configured ? "not_configured" : meta.status === "error" ? "error" : "connected",
      lastTested: meta.lastTested ?? null,
      error: meta.error ?? null,
    };
  }
  return out;
}
