import { Hono } from "hono";
import type { AppEnv } from "../env";
import { all, first, insert, nowIso, run, update } from "../lib/db";
import { analyzeClient, fetchChannelBasics } from "../lib/analysis";
import { handleError } from "../lib/http";
import { ensurePayments } from "../lib/payments";
import { parseChannelInput } from "../lib/youtube";
import { generateSuggestions, type Kind } from "../lib/suggestions";

const handleName = (url: string) => { const p = parseChannelInput(url); return (p.handle ?? p.username ?? p.id ?? url).replace(/^@/, ""); };

const EDITABLE = ["name", "channelUrl", "youtubeChannelId", "channelThumbnail", "channelSummary", "offers", "contentStrategy", "planType", "customPlanLabel", "setupFee", "monthlyFee", "startDate", "status", "discordServerId", "googleAccountEmail", "notes", "contentStyle", "growthOpportunities", "strategyJson"];
export const STAGES = ["WAITING_FOR_FOOTAGE", "FILMING", "EDITING_SHORT_FORM", "EDITING_LONG_FORM", "DESIGNING_THUMBNAIL", "IN_REVIEW", "UPLOADING", "PUBLISHED"];

const LATEST_STAGE = `(SELECT stage FROM ClientProgress p WHERE p.clientId = c.id ORDER BY updatedAt DESC LIMIT 1)`;

export const clients = new Hono<AppEnv>()
  .get("/", async (c) => {
    const rows = await all(c.env.DB, `SELECT c.*, ${LATEST_STAGE} AS currentStage FROM Client c ORDER BY c.status ASC, c.name COLLATE NOCASE`);
    return c.json(rows);
  })
  .post("/", async (c) => {
    const body = await c.req.json<Record<string, unknown>>();
    const channelUrl = String(body.channelUrl ?? "").trim();
    if (!channelUrl && !body.name) return c.json({ error: "Channel URL is required" }, 400);
    const basics: Record<string, unknown> = channelUrl ? await fetchChannelBasics(c.env.DB, channelUrl) : {};
    const data: Record<string, unknown> = {};
    for (const k of EDITABLE) if (body[k] !== undefined && body[k] !== "") data[k] = body[k];
    const id = await insert(c.env.DB, "Client", {
      ...basics,
      ...data,
      name: (body.name as string) || (basics.name as string) || handleName(channelUrl),
      channelUrl: channelUrl || null,
      startDate: (body.startDate as string) || new Date().toISOString().slice(0, 10),
    });
    await insert(c.env.DB, "ClientProgress", { clientId: id, stage: "WAITING_FOR_FOOTAGE", source: "MANUAL", notes: "Client onboarded" });
    await ensurePayments(c.env.DB);
    return c.json(await first(c.env.DB, "SELECT * FROM Client WHERE id = ?", id), 201);
  })
  .get("/:id", async (c) => {
    const id = c.req.param("id");
    const client = await first(c.env.DB, "SELECT * FROM Client WHERE id = ?", id);
    if (!client) return c.json({ error: "Not found" }, 404);
    await ensurePayments(c.env.DB);
    const [progress, team, payments, analytics] = await Promise.all([
      all(c.env.DB, "SELECT * FROM ClientProgress WHERE clientId = ? ORDER BY updatedAt DESC LIMIT 50", id),
      all(c.env.DB, "SELECT * FROM TeamMember WHERE clientId = ? ORDER BY role", id),
      all(c.env.DB, "SELECT * FROM Payment WHERE clientId = ? ORDER BY dueDate DESC", id),
      all(c.env.DB, "SELECT * FROM AnalyticsSnapshot WHERE clientId = ? ORDER BY date DESC LIMIT 30", id),
    ]);
    return c.json({ client, progress, team, payments, analytics });
  })
  .patch("/:id", async (c) => {
    const id = c.req.param("id");
    const body = await c.req.json<Record<string, unknown>>();
    if (body.status === "CHURNED") {
      const cur = await first<{ status: string }>(c.env.DB, "SELECT status FROM Client WHERE id = ?", id);
      if (cur?.status !== "CHURNED") body.churnedAt = nowIso().slice(0, 10);
    } else if (body.status === "ACTIVE") body.churnedAt = null;
    await update(c.env.DB, "Client", id, { ...body, updatedAt: nowIso() }, [...EDITABLE, "churnedAt", "updatedAt"]);
    await ensurePayments(c.env.DB);
    return c.json(await first(c.env.DB, "SELECT * FROM Client WHERE id = ?", id));
  })
  .delete("/:id", async (c) => {
    await run(c.env.DB, "DELETE FROM Client WHERE id = ?", c.req.param("id"));
    return c.json({ ok: true });
  })
  .post("/:id/analyze", async (c) => {
    const id = c.req.param("id");
    try {
      await analyzeClient(c.env.DB, id);
      return c.json(await first(c.env.DB, "SELECT * FROM Client WHERE id = ?", id));
    } catch (err) {
      if (!(err instanceof Error && err.message.includes("not configured"))) {
        await run(c.env.DB, "UPDATE Client SET analysisError = ? WHERE id = ?", String(err instanceof Error ? err.message : err), id);
      }
      return handleError(c, err);
    }
  })
  /** Saved Suggested Titles / Ideas — they stay until "Regenerate" is clicked. */
  .get("/:id/suggestions", async (c) => {
    const rows = await all<{ kind: Kind; payload: string }>(c.env.DB, "SELECT kind, payload FROM ClientSuggestion WHERE clientId = ?", c.req.param("id"));
    const out: Record<string, unknown> = { TITLES: null, IDEAS: null };
    for (const r of rows) out[r.kind] = JSON.parse(r.payload);
    return c.json(out);
  })
  .post("/:id/suggestions/:kind", async (c) => {
    const kind = c.req.param("kind").toUpperCase() as Kind;
    if (kind !== "TITLES" && kind !== "IDEAS") return c.json({ error: "Invalid kind" }, 400);
    try {
      return c.json(await generateSuggestions(c.env.DB, c.env.CACHE, c.req.param("id"), kind));
    } catch (err) {
      return handleError(c, err);
    }
  })
  .post("/:id/progress", async (c) => {
    const { stage, notes } = await c.req.json<{ stage: string; notes?: string }>();
    if (!STAGES.includes(stage)) return c.json({ error: "Invalid stage" }, 400);
    await insert(c.env.DB, "ClientProgress", { clientId: c.req.param("id"), stage, source: "MANUAL", notes: notes ?? null, updatedAt: nowIso() });
    return c.json({ ok: true });
  });
