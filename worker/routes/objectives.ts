import { Hono } from "hono";
import type { AppEnv } from "../env";
import { all, first, insert, run, update } from "../lib/db";
import { getSetting, setSetting } from "../lib/settings";

const GUARANTEE = "30-day guarantee: full refund if a client doesn't see a views increase in their first 30 days. Check every client below that is approaching day 30.";

/** Seed the refund-guarantee rule once (deleting it later is respected). */
async function seed(db: D1Database) {
  if (await getSetting(db, "objectives_seeded")) return;
  await insert(db, "DailyObjective", { text: GUARANTEE, sortOrder: -1 });
  await setSetting(db, "objectives_seeded", "1");
}

export const objectives = new Hono<AppEnv>()
  .get("/", async (c) => {
    await seed(c.env.DB);
    const items = await all(c.env.DB, "SELECT o.*, c.name AS clientName FROM DailyObjective o LEFT JOIN Client c ON c.id = o.clientId ORDER BY o.done, o.sortOrder, o.createdAt");
    // Guarantee tracker: every active client still inside (or just past) their first 30 days.
    const clients = await all<{ id: string; name: string; channelThumbnail: string | null; startDate: string }>(c.env.DB,
      "SELECT id, name, channelThumbnail, startDate FROM Client WHERE status = 'ACTIVE' AND startDate IS NOT NULL ORDER BY startDate DESC");
    const now = Date.now();
    const guarantee = [];
    for (const cl of clients) {
      const day = Math.floor((now - new Date(`${cl.startDate}T00:00:00Z`).getTime()) / 86400_000) + 1;
      if (day < 1 || day > 35) continue;
      const end = new Date(new Date(`${cl.startDate}T00:00:00Z`).getTime() + 30 * 86400_000).toISOString().slice(0, 10);
      const snaps = await all<{ views: number }>(c.env.DB,
        "SELECT views FROM AnalyticsSnapshot WHERE clientId = ? AND views IS NOT NULL AND date >= ? AND date <= ? ORDER BY date", cl.id, cl.startDate, end);
      const viewsChange = snaps.length >= 2 ? snaps.at(-1)!.views - snaps[0].views : null;
      guarantee.push({ ...cl, day, viewsChange, status: day > 30 ? "PAST" : day >= 21 ? "APPROACHING" : "OK" });
    }
    return c.json({ items, guarantee });
  })
  .post("/", async (c) => {
    const b = await c.req.json<{ text: string; clientId?: string }>();
    if (!b.text?.trim()) return c.json({ error: "Text is required" }, 400);
    const max = await first<{ m: number }>(c.env.DB, "SELECT COALESCE(MAX(sortOrder), 0) AS m FROM DailyObjective");
    const id = await insert(c.env.DB, "DailyObjective", { text: b.text.trim(), clientId: b.clientId || null, sortOrder: (max?.m ?? 0) + 1 });
    return c.json(await first(c.env.DB, "SELECT * FROM DailyObjective WHERE id = ?", id), 201);
  })
  .patch("/:id", async (c) => {
    const b = await c.req.json<Record<string, unknown>>();
    if (b.done !== undefined) b.done = b.done ? 1 : 0;
    await update(c.env.DB, "DailyObjective", c.req.param("id"), b, ["text", "done", "clientId", "sortOrder"]);
    return c.json({ ok: true });
  })
  .delete("/:id", async (c) => {
    await run(c.env.DB, "DELETE FROM DailyObjective WHERE id = ?", c.req.param("id"));
    return c.json({ ok: true });
  });
