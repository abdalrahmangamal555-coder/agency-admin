import { Hono } from "hono";
import type { AppEnv } from "../env";
import { INTEGRATIONS, getSettings, integrationStatus, setSetting } from "../lib/settings";

/** Never send secrets back to the browser in full. */
const mask = (v: string) => (v.length <= 8 ? "••••" : `${v.slice(0, 4)}••••${v.slice(-4)}`);
const SECRET_KEYS: string[] = Object.values(INTEGRATIONS).flatMap((i) => [...i.keys]);
const PUBLIC_KEYS = ["anthropic_model", "higgsfield_model_path", "capacity_limit", "welcome_dismissed", "agency_name"];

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
      await setSetting(c.env.DB, k, v === null ? null : String(v).trim());
    }
    return c.json({ ok: true, integrations: await integrationStatus(c.env.DB) });
  })
  .get("/integrations", async (c) => c.json(await integrationStatus(c.env.DB)));
