import { Hono } from "hono";
import type { Env } from "./env";

const app = new Hono<{ Bindings: Env }>().basePath("/api");

const TABLES = [
  "Client", "Payment", "TeamMember", "ClientProgress", "AnalyticsSnapshot",
  "IdeationThread", "IdeationMessage", "ThumbnailSession", "ThumbnailMessage",
  "KnowledgeEntry", "Lead", "AppSetting",
] as const;

// Health check: confirms the Worker and D1 are wired up, and returns row counts per table.
app.get("/health", async (c) => {
  try {
    const results = await c.env.DB.batch(
      TABLES.map((t) => c.env.DB.prepare(`SELECT COUNT(*) AS n FROM ${t}`)),
    );
    const counts = Object.fromEntries(
      TABLES.map((t, i) => [t, (results[i].results[0] as { n: number }).n]),
    );
    return c.json({ ok: true, db: "connected", counts });
  } catch (err) {
    return c.json({ ok: false, db: "error", error: String(err) }, 500);
  }
});

app.notFound((c) => c.json({ error: "Not found" }, 404));
app.onError((err, c) => c.json({ error: err.message }, 500));

export default app;
