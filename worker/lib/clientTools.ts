import type Anthropic from "@anthropic-ai/sdk";
import { all, first } from "./db";
import { getRecentVideos, getYouTubeKey, resolveChannel, formatVideosForPrompt } from "./youtube";

/** Client-side tools that let the AI read the agency's own data. */
export const CLIENT_TOOLS: Anthropic.Beta.BetaTool[] = [
  {
    name: "list_clients",
    description: "List every client of the agency with plan, monthly fee, status and current production stage.",
    input_schema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "get_client",
    description: "Get full details for one client by (partial) name: channel summary, offers, strategy, content style, recent long-form uploads, team and payments.",
    input_schema: { type: "object", properties: { name: { type: "string", description: "Client name or part of it" } }, required: ["name"], additionalProperties: false },
  },
  {
    name: "get_channel_long_form_videos",
    description: "Fetch a YouTube channel's most recent LONG-FORM uploads (4 minutes or longer) with views, via the YouTube Data API. Use for any channel URL or @handle.",
    input_schema: { type: "object", properties: { channel: { type: "string", description: "Channel URL, @handle or channel ID" } }, required: ["channel"], additionalProperties: false },
  },
];

export async function runClientTool(db: D1Database, name: string, input: unknown): Promise<string> {
  const args = (input ?? {}) as Record<string, string>;
  if (name === "list_clients") {
    const rows = await all(db, `SELECT c.name, c.planType, c.customPlanLabel, c.monthlyFee, c.status, c.startDate, c.channelUrl,
      (SELECT stage FROM ClientProgress p WHERE p.clientId = c.id ORDER BY updatedAt DESC LIMIT 1) AS stage FROM Client c ORDER BY c.name`);
    return rows.length ? JSON.stringify(rows) : "The agency has no clients yet.";
  }
  if (name === "get_client") {
    const c = await first<Record<string, unknown>>(db, "SELECT * FROM Client WHERE name LIKE ? ORDER BY length(name) LIMIT 1", `%${args.name}%`);
    if (!c) return `No client matches "${args.name}".`;
    const [team, payments] = await Promise.all([
      all(db, "SELECT name, role, cost FROM TeamMember WHERE clientId = ?", c.id),
      all(db, "SELECT type, amount, dueDate, status FROM Payment WHERE clientId = ? ORDER BY dueDate DESC LIMIT 6", c.id),
    ]);
    const videos = (() => { try { return JSON.parse(String(c.recentVideos ?? "[]")); } catch { return []; } })() as Array<{ isLongForm: boolean }>;
    const { recentVideos: _rv, strategyJson: _sj, ...rest } = c;
    return JSON.stringify({ ...rest, recentLongFormVideos: videos.filter((v) => v.isLongForm).slice(0, 15), team, payments });
  }
  if (name === "get_channel_long_form_videos") {
    const key = await getYouTubeKey(db);
    if (!key) return "YouTube Data API key is not configured. Use web search / web fetch to research the channel instead.";
    const ch = await resolveChannel(key, args.channel);
    const videos = (await getRecentVideos(key, ch.uploadsPlaylistId, 50)).filter((v) => v.isLongForm);
    return `Channel: ${ch.title} (${ch.subscribers.toLocaleString()} subscribers)\nLong-form uploads only (>= 4 min):\n${formatVideosForPrompt(videos) || "none in the last 50 uploads"}`;
  }
  throw new Error(`Unknown tool ${name}`);
}
