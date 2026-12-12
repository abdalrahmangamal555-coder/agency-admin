import { Hono } from "hono";
import type { AppEnv } from "../env";
import { all, first, insert, run, today, update } from "../lib/db";
import { handleError } from "../lib/http";
import { NotConfiguredError } from "../lib/ai";
import { getRecentVideos, getYouTubeKey, resolveChannel } from "../lib/youtube";

interface Snap { id: string; clientId: string; date: string; views: number | null; subscribers: number | null; watchHours: number | null; impressionsCTR: number | null; topVideos: string | null }
const num = (v: unknown) => (v === "" || v == null || Number.isNaN(Number(v)) ? null : Number(v));

/** One snapshot per client per day: a later pull/entry on the same day merges into it. */
async function upsertSnapshot(db: D1Database, clientId: string, date: string, data: Partial<Snap>) {
  const existing = await first<Snap>(db, "SELECT * FROM AnalyticsSnapshot WHERE clientId = ? AND date = ?", clientId, date);
  const clean = Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined && v !== null));
  if (existing) {
    await update(db, "AnalyticsSnapshot", existing.id, clean, ["views", "subscribers", "watchHours", "impressionsCTR", "topVideos"]);
    return existing.id;
  }
  return insert(db, "AnalyticsSnapshot", { clientId, date, ...clean });
}

export const analytics = new Hono<AppEnv>()
  /** All-clients comparison: latest snapshot per client, growth vs ~30 days earlier, and the views series. */
  .get("/", async (c) => {
    const clients = await all<{ id: string; name: string; channelThumbnail: string | null; channelUrl: string | null; youtubeChannelId: string | null; status: string }>(
      c.env.DB, "SELECT id, name, channelThumbnail, channelUrl, youtubeChannelId, status FROM Client ORDER BY name");
    const snaps = await all<Snap>(c.env.DB, "SELECT * FROM AnalyticsSnapshot ORDER BY date ASC");
    const byClient = new Map<string, Snap[]>();
    for (const s of snaps) byClient.set(s.clientId, [...(byClient.get(s.clientId) ?? []), s]);
    const cutoff = new Date(Date.now() - 30 * 86400_000).toISOString().slice(0, 10);
    const rows = clients.map((cl) => {
      const list = byClient.get(cl.id) ?? [];
      const latest = list.at(-1) ?? null;
      const base = [...list].reverse().find((s) => s.date <= cutoff) ?? list[0] ?? null;
      const growth = (k: "views" | "subscribers") => (latest && base && base !== latest && latest[k] != null && base[k] != null ? latest[k]! - base[k]! : null);
      const ctrs = list.map((s) => s.impressionsCTR).filter((v): v is number => v != null);
      return {
        ...cl,
        latest: latest && { ...latest, topVideos: undefined },
        snapshots: list.length,
        viewsGrowth: growth("views"),
        subsGrowth: growth("subscribers"),
        avgCTR: ctrs.length ? ctrs.reduce((a, b) => a + b, 0) / ctrs.length : null,
      };
    });
    const series = snaps.map((s) => ({ clientId: s.clientId, date: s.date, views: s.views, subscribers: s.subscribers, watchHours: s.watchHours }));
    return c.json({ clients: rows, series, youtubeConfigured: !!(await getYouTubeKey(c.env.DB)) });
  })
  .get("/:clientId", async (c) => {
    const id = c.req.param("clientId");
    const client = await first(c.env.DB, "SELECT id, name, channelThumbnail, channelUrl, youtubeChannelId FROM Client WHERE id = ?", id);
    if (!client) return c.json({ error: "Client not found" }, 404);
    const snapshots = await all<Snap>(c.env.DB, "SELECT * FROM AnalyticsSnapshot WHERE clientId = ? ORDER BY date ASC", id);
    return c.json({ client, snapshots, youtubeConfigured: !!(await getYouTubeKey(c.env.DB)) });
  })
  /** Connect a channel by URL, @handle or channel ID. Resolved against YouTube when a key exists. */
  .put("/:clientId/channel", async (c) => {
    const id = c.req.param("clientId");
    const { input } = await c.req.json<{ input: string }>();
    if (!input?.trim()) return c.json({ error: "Enter a channel URL or ID" }, 400);
    const key = await getYouTubeKey(c.env.DB);
    try {
      if (key) {
        const ch = await resolveChannel(key, input);
        await update(c.env.DB, "Client", id, { youtubeChannelId: ch.channelId, channelUrl: `https://www.youtube.com/channel/${ch.channelId}`, channelThumbnail: ch.thumbnail || undefined }, ["youtubeChannelId", "channelUrl", "channelThumbnail"]);
      } else {
        const s = input.trim();
        const isId = /^UC[\w-]{22}$/.test(s);
        await update(c.env.DB, "Client", id, isId ? { youtubeChannelId: s } : { channelUrl: s.startsWith("http") ? s : `https://www.youtube.com/${s.startsWith("@") ? s : `@${s}`}` }, ["youtubeChannelId", "channelUrl"]);
      }
      return c.json(await first(c.env.DB, "SELECT id, name, channelThumbnail, channelUrl, youtubeChannelId FROM Client WHERE id = ?", id));
    } catch (e) { return handleError(c, e); }
  })
  /** Pull current channel stats + top videos from the YouTube Data API and store as today's snapshot. */
  .post("/:clientId/pull", async (c) => {
    const id = c.req.param("clientId");
    try {
      const key = await getYouTubeKey(c.env.DB);
      if (!key) throw new NotConfiguredError("youtube");
      const cl = await first<{ youtubeChannelId: string | null; channelUrl: string | null }>(c.env.DB, "SELECT youtubeChannelId, channelUrl FROM Client WHERE id = ?", id);
      if (!cl) return c.json({ error: "Client not found" }, 404);
      const input = cl.youtubeChannelId ?? cl.channelUrl;
      if (!input) return c.json({ error: "Connect a YouTube channel first" }, 400);
      const ch = await resolveChannel(key, input);
      const videos = await getRecentVideos(key, ch.uploadsPlaylistId, 50);
      const top = [...videos].sort((a, b) => b.views - a.views).slice(0, 10)
        .map((v) => ({ id: v.id, title: v.title, views: v.views, likes: v.likes, comments: v.comments, publishedAt: v.publishedAt, thumbnail: v.thumbnail, isLongForm: v.isLongForm }));
      if (!cl.youtubeChannelId) await update(c.env.DB, "Client", id, { youtubeChannelId: ch.channelId }, ["youtubeChannelId"]);
      await update(c.env.DB, "Client", id, { channelStats: JSON.stringify({ subscribers: ch.subscribers, totalViews: ch.totalViews, videoCount: ch.videoCount }) }, ["channelStats"]);
      await upsertSnapshot(c.env.DB, id, today(), { views: ch.totalViews, subscribers: ch.subscribers, topVideos: JSON.stringify(top) });
      return c.json({ ok: true });
    } catch (e) { return handleError(c, e); }
  })
  /** Manual entry (works without any key; also the only source of CTR and watch time). */
  .post("/:clientId/manual", async (c) => {
    const id = c.req.param("clientId");
    const b = await c.req.json<Record<string, unknown>>();
    const date = typeof b.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(b.date) ? b.date : today();
    const data = { views: num(b.views), subscribers: num(b.subscribers), watchHours: num(b.watchHours), impressionsCTR: num(b.impressionsCTR) };
    if (Object.values(data).every((v) => v == null)) return c.json({ error: "Enter at least one number" }, 400);
    await upsertSnapshot(c.env.DB, id, date, data);
    return c.json({ ok: true });
  })
  .delete("/snapshot/:id", async (c) => {
    await run(c.env.DB, "DELETE FROM AnalyticsSnapshot WHERE id = ?", c.req.param("id"));
    return c.json({ ok: true });
  });
