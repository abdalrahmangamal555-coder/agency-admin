import { Hono } from "hono";
import type { AppEnv, Env } from "./env";
import { clients } from "./routes/clients";
import { team } from "./routes/team";
import { settings } from "./routes/settings";
import { payments } from "./routes/payments";
import { money } from "./routes/money";
import { ideation } from "./routes/ideation";
import { thumbnails, images } from "./routes/thumbnails";
import { knowledge } from "./routes/knowledge";
import { analytics } from "./routes/analytics";
import { leads } from "./routes/leads";
import { objectives } from "./routes/objectives";
import { auth } from "./routes/auth";
import { getViewer, readCookie } from "./lib/auth";
import { runDiscordAgent } from "./lib/discord";

const app = new Hono<AppEnv>().basePath("/api");

const TABLES = [
  "Client", "Payment", "TeamMember", "ClientProgress", "AnalyticsSnapshot",
  "IdeationThread", "IdeationMessage", "ThumbnailSession", "ThumbnailMessage",
  "KnowledgeEntry", "Lead", "AppSetting",
] as const;

app.get("/health", async (c) => {
  try {
    const results = await c.env.DB.batch(TABLES.map((t) => c.env.DB.prepare(`SELECT COUNT(*) AS n FROM ${t}`)));
    const counts = Object.fromEntries(TABLES.map((t, i) => [t, (results[i].results[0] as { n: number }).n]));
    return c.json({ ok: true, db: "connected", counts });
  } catch (err) {
    return c.json({ ok: false, db: "error", error: String(err) }, 500);
  }
});

/** Everything under /api needs a session, except signing in and the health check. */
const PUBLIC = ["/api/health", "/api/auth/me", "/api/auth/setup", "/api/auth/login", "/api/auth/super", "/api/auth/logout"];
const ADMIN_ONLY = [/^\/api\/auth\/(users|super-password)/, /^\/api\/settings\/(integrations\/[^/]+|discord)/];
app.use("*", async (c, next) => {
  if (PUBLIC.includes(c.req.path)) return next();
  const viewer = await getViewer(c.env.DB, readCookie(c.req.header("cookie")));
  if (!viewer) return c.json({ error: "Sign in required" }, 401);
  c.set("userId", viewer.userId);
  c.set("role", viewer.role);
  const adminOnly = ADMIN_ONLY.some((r) => r.test(c.req.path) && (c.req.method !== "GET" || !c.req.path.endsWith("/discord")))
    || (c.req.path === "/api/settings" && c.req.method !== "GET");
  if (adminOnly && viewer.role === "MEMBER") return c.json({ error: "Only admins can change this" }, 403);
  return next();
});

app.route("/auth", auth);
app.route("/clients", clients);
app.route("/team", team);
app.route("/settings", settings);
app.route("/payments", payments);
app.route("/money", money);
app.route("/ideation", ideation);
app.route("/thumbnails", thumbnails);
app.route("/images", images);
app.route("/knowledge", knowledge);
app.route("/analytics", analytics);
app.route("/leads", leads);
app.route("/objectives", objectives);

app.notFound((c) => c.json({ error: "Not found" }, 404));
app.onError((err, c) => {
  console.error(err);
  return c.json({ error: err.message }, 500);
});

export default {
  fetch: app.fetch,
  /** Cron Trigger (every ~30 min): read-only Discord agent updates production stages. */
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(runDiscordAgent(env).then((log) => console.log("discord agent", JSON.stringify(log))));
  },
} satisfies ExportedHandler<Env>;
