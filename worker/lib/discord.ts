import type { Env } from "../env";
import { all, insert, nowIso } from "./db";
import { ask } from "./ai";
import { getSetting, isConfigured, setSetting } from "./settings";

const API = "https://discord.com/api/v10";
const STAGES = ["WAITING_FOR_FOOTAGE", "FILMING", "EDITING_SHORT_FORM", "EDITING_LONG_FORM", "DESIGNING_THUMBNAIL", "IN_REVIEW", "UPLOADING", "PUBLISHED"];
const PROMPT = "Based on these team Discord messages, determine the current production stage for this client. Stages: WAITING_FOR_FOOTAGE, FILMING, EDITING_SHORT_FORM, EDITING_LONG_FORM, DESIGNING_THUMBNAIL, IN_REVIEW, UPLOADING, PUBLISHED. Return only the stage name and brief reasoning.";
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9؀-ۿ]+/g, "");

/** Read-only Discord calls: GET only, never posts. */
async function dc<T>(token: string, path: string): Promise<T> {
  const res = await fetch(`${API}${path}`, { headers: { Authorization: `Bot ${token}` } });
  if (res.status === 429) {
    const wait = Number(res.headers.get("retry-after") ?? 1);
    await new Promise((r) => setTimeout(r, Math.min(wait, 5) * 1000));
    return dc(token, path);
  }
  if (!res.ok) throw new Error(`Discord ${path}: ${res.status} ${(await res.text()).slice(0, 200)}`);
  return res.json() as Promise<T>;
}

export async function testDiscord(token: string) {
  const me = await dc<{ username: string }>(token, "/users/@me");
  const guilds = await dc<Array<{ id: string }>>(token, "/users/@me/guilds");
  return `${me.username} · in ${guilds.length} server${guilds.length === 1 ? "" : "s"}`;
}

interface Msg { id: string; content: string; timestamp: string; author: { username: string; bot?: boolean } }
interface RunLog { at: string; servers: number; matched: string[]; updated: Array<{ client: string; stage: string }>; skipped: number; errors: string[] }

/** One agent pass: match servers to clients by name, read recent messages, let Claude pick the stage. */
export async function runDiscordAgent(env: Env): Promise<RunLog> {
  const log: RunLog = { at: nowIso(), servers: 0, matched: [], updated: [], skipped: 0, errors: [] };
  const token = await getSetting(env.DB, "discord_bot_token");
  if (!token) { log.errors.push("Discord bot not configured"); return log; }
  const claudeReady = await isConfigured(env.DB, "claude");
  try {
    const guilds = await dc<Array<{ id: string; name: string }>>(token, "/users/@me/guilds");
    log.servers = guilds.length;
    const clients = await all<{ id: string; name: string; discordServerId: string | null; stage: string | null }>(env.DB,
      `SELECT c.id, c.name, c.discordServerId, (SELECT stage FROM ClientProgress p WHERE p.clientId = c.id ORDER BY updatedAt DESC LIMIT 1) AS stage
       FROM Client c WHERE c.status = 'ACTIVE'`);
    for (const g of guilds) {
      const client = clients.find((c) => c.discordServerId === g.id) ?? clients.find((c) => norm(c.name) && (norm(g.name) === norm(c.name) || norm(g.name).includes(norm(c.name))));
      if (!client) continue;
      log.matched.push(`${g.name} → ${client.name}`);
      try {
        if (!client.discordServerId) await env.DB.prepare("UPDATE Client SET discordServerId = ? WHERE id = ?").bind(g.id, client.id).run();
        const channels = await dc<Array<{ id: string; name: string; type: number; last_message_id?: string | null }>>(token, `/guilds/${g.id}/channels`);
        const text = channels.filter((ch) => (ch.type === 0 || ch.type === 5) && ch.last_message_id)
          .sort((a, b) => (BigInt(b.last_message_id!) > BigInt(a.last_message_id!) ? 1 : -1)).slice(0, 5);
        const newest = text[0]?.last_message_id ?? null;
        const seenKey = `discord_seen:${g.id}`;
        if (!newest || newest === (await getSetting(env.DB, seenKey))) { log.skipped++; continue; } // nothing new → no AI call
        const lines: string[] = [];
        for (const ch of text) {
          try {
            const msgs = await dc<Msg[]>(token, `/channels/${ch.id}/messages?limit=40`);
            for (const m of msgs.reverse()) if (m.content?.trim()) lines.push(`[${m.timestamp.slice(0, 16).replace("T", " ")}] #${ch.name} ${m.author.username}: ${m.content.slice(0, 500)}`);
          } catch { /* channel not readable by the bot: skip */ }
        }
        if (!lines.length) { log.skipped++; continue; }
        if (!claudeReady) { log.errors.push("Claude API key missing — stages can't be determined"); break; }
        lines.sort();
        const answer = await ask(env.DB, {
          system: "You track video production for a content agency. Answer with the stage name on the first line, then one or two sentences of reasoning.",
          messages: [{ role: "user", content: `${PROMPT}\n\nClient: ${client.name}\nCurrent stage on record: ${client.stage ?? "unknown"}\n\nMessages (oldest first):\n${lines.slice(-150).join("\n")}` }],
          maxTokens: 600, effort: "low",
        });
        const stage = STAGES.find((s) => answer.toUpperCase().includes(s));
        if (!stage) { log.errors.push(`${client.name}: no stage in AI answer`); continue; }
        await setSetting(env.DB, seenKey, newest);
        if (stage !== client.stage) {
          const reasoning = answer.replace(new RegExp(stage, "i"), "").replace(/^[\s:.\-–—*]+/, "").trim().slice(0, 600);
          await insert(env.DB, "ClientProgress", { clientId: client.id, stage, source: "AI_DISCORD", notes: reasoning || null, updatedAt: nowIso() });
          log.updated.push({ client: client.name, stage });
        }
      } catch (e) { log.errors.push(`${client.name}: ${(e as Error).message}`); }
    }
  } catch (e) { log.errors.push((e as Error).message); }
  await setSetting(env.DB, "discord_last_run", JSON.stringify(log));
  return log;
}
