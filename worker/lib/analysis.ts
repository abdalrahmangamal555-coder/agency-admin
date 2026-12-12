import { ask, extractJson } from "./ai";
import { first, nowIso, update } from "./db";
import { formatVideosForPrompt, getRecentVideos, getYouTubeKey, resolveChannel, scrapeChannelBasics, type Video } from "./youtube";

interface Analysis {
  name?: string;
  channelSummary: string;
  contentStyle: string;
  offers: string;
  strategy: Array<{ bullet: string; reasoning: string }>;
  growthOpportunities: string;
}

const SYSTEM = `You are a senior YouTube growth strategist at a content agency that builds in-house content teams for personal-brand entrepreneurs.
Classification rule you must always follow: a video 4 minutes or longer is LONG-FORM; anything under 4 minutes is SHORT-FORM. Never use the channel's "Shorts" tab as the definition. Base strategy primarily on long-form performance, but note short-form patterns too.
Return ONLY a JSON object, no prose, with this exact shape:
{
  "name": "creator or channel name",
  "channelSummary": "3-5 sentences: who they are, niche, audience, current performance",
  "contentStyle": "how their content looks and feels: formats, length, hooks, editing, thumbnails, titles",
  "offers": "what they sell (products, coaching, courses, services, sponsors) and how content funnels to it",
  "strategy": [ { "bullet": "ONE short sentence: change X to Y", "reasoning": "full reasoning with evidence from their videos" } ],
  "growthOpportunities": "the biggest growth levers, as short paragraphs or a dash list"
}
Give 5-8 strategy bullets. Each bullet must name the thing to change and what to change it to.`;

/** Fetches the latest channel data and runs the AI analysis for a client. */
export async function analyzeClient(db: D1Database, clientId: string) {
  const client = await first<{ id: string; name: string; channelUrl: string | null; youtubeChannelId: string | null }>(
    db, "SELECT id, name, channelUrl, youtubeChannelId FROM Client WHERE id = ?", clientId,
  );
  if (!client) throw new Error("Client not found");
  const source = client.youtubeChannelId || client.channelUrl;
  if (!source) throw new Error("This client has no channel URL");

  // 1) Fresh channel data (YouTube API if configured, otherwise public page metadata + AI web research)
  let videos: Video[] = [];
  let channelInfo = "";
  const patch: Record<string, unknown> = {};
  const ytKey = await getYouTubeKey(db);
  if (ytKey) {
    const ch = await resolveChannel(ytKey, source);
    videos = await getRecentVideos(ytKey, ch.uploadsPlaylistId, 50);
    Object.assign(patch, {
      youtubeChannelId: ch.channelId,
      channelThumbnail: ch.thumbnail,
      channelStats: JSON.stringify({ subscribers: ch.subscribers, totalViews: ch.totalViews, videoCount: ch.videoCount }),
      recentVideos: JSON.stringify(videos),
    });
    channelInfo = `Channel: ${ch.title}\nSubscribers: ${ch.subscribers.toLocaleString()}\nTotal views: ${ch.totalViews.toLocaleString()}\nVideos: ${ch.videoCount}\nAbout: ${ch.description.slice(0, 1500)}\n\nLatest uploads (newest first):\n${formatVideosForPrompt(videos)}`;
  } else {
    const basics = await scrapeChannelBasics(client.channelUrl ?? source);
    if (basics.thumbnail) patch.channelThumbnail = basics.thumbnail;
    if (basics.channelId) patch.youtubeChannelId = basics.channelId;
    channelInfo = `Channel URL: ${client.channelUrl}\nName: ${basics.title ?? client.name}\nAbout: ${basics.description ?? "unknown"}\n\nNo YouTube API data is available. Use web search and web fetch to research this channel's MOST RECENT uploads (titles, lengths, views) and what the creator sells before answering.`;
  }

  // 2) AI analysis
  const text = await ask(db, {
    system: SYSTEM,
    messages: [{ role: "user", content: `Analyze this YouTube channel for our agency.\n\n${channelInfo}` }],
    web: !ytKey,
    effort: "medium",
  });
  const a = extractJson<Analysis>(text);
  await update(db, "Client", clientId, {
    ...patch,
    ...(a.name && (!client.name || client.name === client.channelUrl || (client.channelUrl ?? "").toLowerCase().includes(client.name.toLowerCase())) ? { name: a.name } : {}),
    channelSummary: a.channelSummary,
    contentStyle: a.contentStyle,
    offers: a.offers,
    contentStrategy: (a.strategy ?? []).map((s) => `• ${s.bullet}`).join("\n"),
    strategyJson: JSON.stringify(a.strategy ?? []),
    growthOpportunities: a.growthOpportunities,
    analyzedAt: nowIso(),
    analysisError: null,
    updatedAt: nowIso(),
  }, ["youtubeChannelId", "channelThumbnail", "channelStats", "recentVideos", "name", "channelSummary", "contentStyle", "offers", "contentStrategy", "strategyJson", "growthOpportunities", "analyzedAt", "analysisError", "updatedAt"]);
}

/** Basic channel info without AI (used right after creating a client). */
export async function fetchChannelBasics(db: D1Database, channelUrl: string) {
  const ytKey = await getYouTubeKey(db);
  if (ytKey) {
    try {
      const ch = await resolveChannel(ytKey, channelUrl);
      const videos = await getRecentVideos(ytKey, ch.uploadsPlaylistId, 50);
      return {
        name: ch.title, youtubeChannelId: ch.channelId, channelThumbnail: ch.thumbnail,
        channelStats: JSON.stringify({ subscribers: ch.subscribers, totalViews: ch.totalViews, videoCount: ch.videoCount }),
        recentVideos: JSON.stringify(videos),
      };
    } catch { /* fall back to scraping */ }
  }
  const b = await scrapeChannelBasics(channelUrl);
  return { name: b.title, youtubeChannelId: b.channelId, channelThumbnail: b.thumbnail };
}
