import { getSetting } from "./settings";

const API = "https://www.googleapis.com/youtube/v3";
export const LONG_FORM_SECONDS = 240; // 4-minute rule: >= 4 min is long-form

export interface Video {
  id: string;
  title: string;
  publishedAt: string;
  durationSec: number;
  isLongForm: boolean;
  views: number;
  likes: number;
  comments: number;
  thumbnail: string;
}
export interface ChannelInfo {
  channelId: string;
  title: string;
  description: string;
  thumbnail: string;
  subscribers: number;
  totalViews: number;
  videoCount: number;
  uploadsPlaylistId: string;
}

export function parseDuration(iso: string): number {
  const m = iso.match(/P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!m) return 0;
  return (+(m[1] ?? 0)) * 86400 + (+(m[2] ?? 0)) * 3600 + (+(m[3] ?? 0)) * 60 + (+(m[4] ?? 0));
}

export function parseChannelInput(input: string): { id?: string; handle?: string; username?: string } {
  const s = input.trim();
  if (/^UC[\w-]{22}$/.test(s)) return { id: s };
  if (s.startsWith("@")) return { handle: s };
  try {
    const u = new URL(s.startsWith("http") ? s : `https://${s}`);
    const parts = u.pathname.split("/").filter(Boolean);
    if (parts[0]?.startsWith("@")) return { handle: parts[0] };
    if (parts[0] === "channel" && parts[1]) return { id: parts[1] };
    if (parts[0] === "user" && parts[1]) return { username: parts[1] };
    if (parts[0] === "c" && parts[1]) return { handle: `@${parts[1]}` };
    if (parts[0]) return { handle: `@${parts[0]}` };
  } catch { /* fall through */ }
  return { handle: s.startsWith("@") ? s : `@${s}` };
}

async function yt<T>(key: string, path: string, params: Record<string, string>): Promise<T> {
  const qs = new URLSearchParams({ ...params, key });
  const res = await fetch(`${API}/${path}?${qs}`);
  const body = (await res.json()) as T & { error?: { message: string } };
  if (!res.ok) throw new Error(`YouTube API: ${body.error?.message ?? res.status}`);
  return body;
}

export async function getYouTubeKey(db: D1Database) {
  return getSetting(db, "youtube_api_key");
}

type ChannelsResp = { items?: Array<{ id: string; snippet: { title: string; description: string; thumbnails: Record<string, { url: string }> }; statistics: { subscriberCount?: string; viewCount?: string; videoCount?: string }; contentDetails: { relatedPlaylists: { uploads: string } } }> };

export async function resolveChannel(key: string, input: string): Promise<ChannelInfo> {
  const p = parseChannelInput(input);
  const params: Record<string, string> = { part: "snippet,statistics,contentDetails" };
  if (p.id) params.id = p.id;
  else if (p.username) params.forUsername = p.username;
  else params.forHandle = p.handle!;
  const r = await yt<ChannelsResp>(key, "channels", params);
  const c = r.items?.[0];
  if (!c) throw new Error("Channel not found on YouTube");
  const th = c.snippet.thumbnails;
  return {
    channelId: c.id,
    title: c.snippet.title,
    description: c.snippet.description,
    thumbnail: (th.high ?? th.medium ?? th.default)?.url ?? "",
    subscribers: +(c.statistics.subscriberCount ?? 0),
    totalViews: +(c.statistics.viewCount ?? 0),
    videoCount: +(c.statistics.videoCount ?? 0),
    uploadsPlaylistId: c.contentDetails.relatedPlaylists.uploads,
  };
}

/** Most recent uploads (newest first), classified by the 4-minute rule. */
export async function getRecentVideos(key: string, uploadsPlaylistId: string, max = 50): Promise<Video[]> {
  const pl = await yt<{ items?: Array<{ contentDetails: { videoId: string } }> }>(key, "playlistItems", {
    part: "contentDetails", playlistId: uploadsPlaylistId, maxResults: String(Math.min(max, 50)),
  });
  const ids = (pl.items ?? []).map((i) => i.contentDetails.videoId);
  if (!ids.length) return [];
  const v = await yt<{ items?: Array<{ id: string; snippet: { title: string; publishedAt: string; thumbnails: Record<string, { url: string }> }; contentDetails: { duration: string }; statistics: { viewCount?: string; likeCount?: string; commentCount?: string } }> }>(key, "videos", {
    part: "snippet,contentDetails,statistics", id: ids.join(","),
  });
  return (v.items ?? [])
    .map((x) => {
      const d = parseDuration(x.contentDetails.duration);
      return {
        id: x.id,
        title: x.snippet.title,
        publishedAt: x.snippet.publishedAt,
        durationSec: d,
        isLongForm: d >= LONG_FORM_SECONDS,
        views: +(x.statistics.viewCount ?? 0),
        likes: +(x.statistics.likeCount ?? 0),
        comments: +(x.statistics.commentCount ?? 0),
        thumbnail: (x.snippet.thumbnails.high ?? x.snippet.thumbnails.medium ?? x.snippet.thumbnails.default)?.url ?? "",
      };
    })
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
}

/** Keyless fallback: read public metadata (name, avatar, channel id) from the channel page. */
export async function scrapeChannelBasics(url: string): Promise<Partial<ChannelInfo>> {
  try {
    const res = await fetch(url.startsWith("http") ? url : `https://www.youtube.com/${url}`, {
      headers: { "user-agent": "Mozilla/5.0 (compatible; AgencyAdmin/1.0)", "accept-language": "en" },
    });
    const html = await res.text();
    const meta = (p: string) => html.match(new RegExp(`<meta property="${p}" content="([^"]*)"`))?.[1];
    const decode = (s?: string) => s?.replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&quot;/g, '"');
    return {
      title: decode(meta("og:title")),
      thumbnail: meta("og:image"),
      description: decode(meta("og:description")),
      channelId: html.match(/"(?:channelId|externalId)":"(UC[\w-]{22})"/)?.[1],
    };
  } catch {
    return {};
  }
}

export function formatVideosForPrompt(videos: Video[]) {
  return videos
    .map((v) => `- [${v.isLongForm ? "LONG" : "SHORT"} ${Math.round(v.durationSec / 60)}m] "${v.title}" — ${v.views.toLocaleString()} views, published ${v.publishedAt.slice(0, 10)}`)
    .join("\n");
}
