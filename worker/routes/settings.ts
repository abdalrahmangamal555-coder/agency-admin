import { Hono } from "hono";
import type { AppEnv } from "../env";
import { INTEGRATIONS, getSetting, getSettings, integrationStatus, setSetting, type IntegrationId } from "../lib/settings";
import { testHiggsfield } from "../lib/higgsfield";
import { runDiscordAgent, testDiscord } from "../lib/discord";

/** Never send secrets back to the browser in full. */
const mask = (v: string) => (v.length <= 8 ? "••••" : `${v.slice(0, 4)}••••${v.slice(-4)}`);
const SECRET_KEYS: string[] = Object.values(INTEGRATIONS).flatMap((i) => [...i.keys]);
const PUBLIC_KEYS = ["anthropic_model", "higgsfield_model_path", "capacity_limit", "welcome_dismissed", "agency_name"];
const ownerOf = (key: string) => (Object.entries(INTEGRATIONS).find(([, d]) => (d.keys as readonly string[]).includes(key))?.[0] ?? null) as IntegrationId | null;

async function check(res: Response, what: string) {
  if (res.ok) return;
  let msg = `${res.status}`;
  try { const b = (await res.json()) as { error?: { message?: string } | string; message?: string }; msg = typeof b.error === "string" ? b.error : b.error?.message ?? b.message ?? msg; } catch { /* ignore */ }
  throw new Error(`${what} rejected the key: ${msg}`);
}

/** Real verification calls, one per integration. Returns a short detail string. */
const TESTS: Record<IntegrationId, (db: D1Database) => Promise<string>> = {
  async claude(db) {
    const key = (await getSetting(db, "anthropic_api_key"))!;
    await check(await fetch("https://api.anthropic.com/v1/models?limit=1", { headers: { "x-api-key": key, "anthropic-version": "2023-06-01" } }), "Anthropic");
    return "API key accepted";
  },
  async higgsfield(db) { await testHiggsfield(db); return "Key and secret accepted"; },
  async youtube(db) {
    const key = (await getSetting(db, "youtube_api_key"))!;
    await check(await fetch(`https://www.googleapis.com/youtube/v3/videos?part=id&chart=mostPopular&maxResults=1&key=${encodeURIComponent(key)}`), "YouTube");
    return "YouTube Data API v3 reachable";
  },
  async discord(db) { return testDiscord((await getSetting(db, "discord_bot_token"))!); },
  async notion(db) {
    const key = (await getSetting(db, "notion_token"))!;
    await check(await fetch("https://api.notion.com/v1/users/me", { headers: { Authorization: `Bearer ${key}`, "Notion-Version": "2022-06-28" } }), "Notion");
    return "Integration token accepted";
  },
};

export const settings = new Hono<AppEnv>()
  .get("/", async (c) => {
    const s = await getSettings(c.env.DB, "");
    const out: Record<string, string> = {};
    for (const k of SECRET_KEYS) if (s[k]) out[k] = mask(s[k]);
    for (const k of PUBLIC_KEYS) if (s[k]) out[k] = s[k];
    return c.json({ values: out, integrations: await integrationStatus(c.env.DB) });
  })
  .put("/", async (c) => {
    const body = await c.req.json<Record<string, string | null>>();
    for (const [k, v] of Object.entries(body)) {
      if (![...SECRET_KEYS, ...PUBLIC_KEYS].includes(k)) continue;
      if (typeof v === "string" && v.includes("••••")) continue; // unchanged masked value
      const val = v === null ? null : String(v).trim();
      const owner = ownerOf(k);
      if (owner && val !== (await getSetting(c.env.DB, k))) await setSetting(c.env.DB, `status:${owner}`, null); // new key → untested
      await setSetting(c.env.DB, k, val);
    }
    return c.json({ ok: true, integrations: await integrationStatus(c.env.DB) });
  })
  .get("/integrations", async (c) => c.json(await integrationStatus(c.env.DB)))
  .post("/integrations/:id/test", async (c) => {
    const id = c.req.param("id") as IntegrationId;
    if (!TESTS[id]) return c.json({ error: "Unknown integration" }, 404);
    const status = (await integrationStatus(c.env.DB))[id];
    if (!status.configured) return c.json({ ok: false, error: "Add the key first" }, 400);
    const lastTested = new Date().toISOString();
    try {
      const detail = await TESTS[id](c.env.DB);
      await setSetting(c.env.DB, `status:${id}`, JSON.stringify({ status: "connected", lastTested, error: null, detail }));
      return c.json({ ok: true, detail, integrations: await integrationStatus(c.env.DB) });
    } catch (e) {
      const error = (e as Error).message.slice(0, 300);
      await setSetting(c.env.DB, `status:${id}`, JSON.stringify({ status: "error", lastTested, error }));
      return c.json({ ok: false, error, integrations: await integrationStatus(c.env.DB) });
    }
  })
  .delete("/integrations/:id", async (c) => {
    const def = INTEGRATIONS[c.req.param("id") as IntegrationId];
    if (!def) return c.json({ error: "Unknown integration" }, 404);
    for (const k of def.keys) await setSetting(c.env.DB, k, null);
    await setSetting(c.env.DB, `status:${c.req.param("id")}`, null);
    return c.json({ ok: true, integrations: await integrationStatus(c.env.DB) });
  })
  .get("/discord", async (c) => {
    const raw = await getSetting(c.env.DB, "discord_last_run");
    return c.json({ lastRun: raw ? JSON.parse(raw) : null });
  })
  .post("/discord/run", async (c) => c.json({ lastRun: await runDiscordAgent(c.env) }));
