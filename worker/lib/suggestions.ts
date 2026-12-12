import { ask, extractJson } from "./ai";
import { first, run, uid } from "./db";
import { knowledgeBlock } from "./knowledge";
import { formatVideosForPrompt, getRecentVideos, getYouTubeKey, resolveChannel, type Video } from "./youtube";

export type Kind = "TITLES" | "IDEAS";

interface ClientRow { id: string; name: string; channelUrl: string | null; youtubeChannelId: string | null; channelSummary: string | null; contentStyle: string | null; offers: string | null; recentVideos: string | null }

/** Latest long-form uploads (4-minute rule): fresh from YouTube when possible, else the last analysis pull. */
async function longFormVideos(db: D1Database, c: ClientRow): Promise<Video[] | null> {
  const key = await getYouTubeKey(db);
  const source = c.youtubeChannelId || c.channelUrl;
  if (key && source) {
    try {
      const ch = await resolveChannel(key, source);
      const vids = await getRecentVideos(key, ch.uploadsPlaylistId, 50);
      await run(db, "UPDATE Client SET recentVideos = ? WHERE id = ?", JSON.stringify(vids), c.id);
      return vids.filter((v) => v.isLongForm);
    } catch { /* fall back to cached */ }
  }
  try {
    const cached = JSON.parse(c.recentVideos ?? "null") as Video[] | null;
    return cached ? cached.filter((v) => v.isLongForm) : null;
  } catch { return null; }
}

export async function generateSuggestions(db: D1Database, cache: KVNamespace, clientId: string, kind: Kind) {
  const c = await first<ClientRow>(db, "SELECT id, name, channelUrl, youtubeChannelId, channelSummary, contentStyle, offers, recentVideos FROM Client WHERE id = ?", clientId);
  if (!c) throw new Error("Client not found");
  const videos = await longFormVideos(db, c);
  const [globalK, clientK] = await Promise.all([
    knowledgeBlock(db, cache, "VIDEO_GLOBAL"),
    knowledgeBlock(db, cache, kind === "TITLES" ? "CLIENT_TITLES" : "CLIENT_IDEAS", clientId),
  ]);
  const context = `Client: ${c.name}\nChannel: ${c.channelUrl ?? "unknown"}\nSummary: ${c.channelSummary ?? "n/a"}\nContent style: ${c.contentStyle ?? "n/a"}\nWhat they sell: ${c.offers ?? "n/a"}`;
  const videoBlock = videos?.length
    ? `Their most recent LONG-FORM uploads (>= 4 minutes; shorts excluded), newest first:\n${formatVideosForPrompt(videos.slice(0, kind === "TITLES" ? 5 : 20))}`
    : `No upload data is stored. Use web search / web fetch to find this channel's most recent LONG-FORM uploads (4 minutes or longer only — ignore Shorts and anything under 4 minutes).`;
  const system = [globalK, clientK, `You are a YouTube packaging strategist for a content agency. Only consider long-form videos (4 minutes or longer). Follow the trained knowledge above; where the client-specific knowledge conflicts with the global knowledge, the client-specific knowledge wins.`].filter(Boolean).join("\n\n");

  const instruction = kind === "TITLES"
    ? `For EACH of the client's last 5 long-form uploads, write 3 alternative titles that would get a higher click-through rate while staying truthful to the video.
Return ONLY JSON: {"videos": [{"originalTitle": "...", "videoId": "id if known else null", "views": number or null, "alternatives": [{"title": "...", "why": "one short sentence"}]}]}  (5 videos × 3 alternatives = 15 titles)`
    : `Generate 8 fresh LONG-FORM video ideas tailored to this client — grounded in what has worked on their channel, their offers and audience.
Return ONLY JSON: {"ideas": [{"title": "packaged title", "hook": "first 10 seconds", "angle": "the concept in one or two sentences", "why": "why it will work for this channel"}]}`;

  const text = await ask(db, {
    system,
    messages: [{ role: "user", content: `${context}\n\n${videoBlock}\n\n${instruction}` }],
    web: !videos?.length,
    effort: "medium",
    maxTokens: 8000,
  });
  const payload = extractJson<Record<string, unknown>>(text);
  const json = JSON.stringify({ ...payload, generatedAt: new Date().toISOString(), source: videos?.length ? "youtube" : "web" });
  await run(db,
    `INSERT INTO ClientSuggestion (id, clientId, kind, payload, createdAt) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(clientId, kind) DO UPDATE SET payload = excluded.payload, createdAt = excluded.createdAt`,
    uid(), clientId, kind, json, new Date().toISOString());
  return JSON.parse(json);
}
