import { Hono } from "hono";
import type Anthropic from "@anthropic-ai/sdk";
import type { AppEnv } from "../env";
import { ask, extractJson, getClaude } from "../lib/ai";
import { all, first, insert, nowIso, run, uid, update } from "../lib/db";
import { handleError } from "../lib/http";
import { knowledgeBlock } from "../lib/knowledge";
import { checkImage, submitImage } from "../lib/higgsfield";
import { dataUrlToBytes, storeImage, storeRemoteImage } from "../lib/images";
import { isConfigured } from "../lib/settings";

const SYSTEM = `You are an elite YouTube thumbnail art director for personal-brand creators.
For every request:
1. Explain your creative direction in 2-4 sentences: composition, subject/expression, text (if any, max 3-4 bold words), color palette, contrast, and WHY — tie it to the trained thumbnail principles above when they apply.
2. Write an optimized prompt for the nano-banana-pro image model: 16:9, 4K, bold and readable at small sizes, high contrast, emotionally compelling, clean focal point. Describe the scene concretely (subject, expression, framing, lighting, background, colors, any on-image text in quotes).
The conversation is contextual: when the user says "make the background darker", "try it without text", "blue palette version", revise the PREVIOUS image prompt accordingly instead of starting over. Learn from ratings: lean toward what scored 4-5 stars, away from 1-2.
Return ONLY JSON: {"reply": "your creative direction (markdown allowed)", "imagePrompt": "the full nano-banana-pro prompt"}`;

interface Msg { id: string; role: "user" | "assistant"; content: string; imageUrl: string | null; rating: number | null; genPrompt: string | null; genStatus: string | null }

/** Turn the stored session into model context, including what was generated and how it was rated. */
function toContext(rows: Msg[]): Anthropic.Beta.BetaMessageParam[] {
  const out: Anthropic.Beta.BetaMessageParam[] = [];
  for (const m of rows) {
    let text = m.content;
    if (m.role === "assistant" && m.genPrompt && !m.content) {
      text = `[Generated image with prompt: "${m.genPrompt}"${m.rating ? ` — user rated it ${m.rating}/5` : ""}]`;
    }
    if (!text) continue;
    const last = out[out.length - 1];
    if (last && last.role === m.role && typeof last.content === "string") last.content += `\n\n${text}`;
    else out.push({ role: m.role, content: text });
  }
  return out;
}

async function startGeneration(c: { env: AppEnv["Bindings"] }, sessionId: string, prompt: string, extra: Record<string, unknown> = {}) {
  const id = uid();
  try {
    const requestId = await submitImage(c.env.DB, prompt);
    await insert(c.env.DB, "ThumbnailMessage", { id, sessionId, role: "assistant", content: "", genPrompt: prompt, genStatus: "pending", genRequestId: requestId, timestamp: nowIso(), ...extra });
  } catch (e) {
    await insert(c.env.DB, "ThumbnailMessage", { id, sessionId, role: "assistant", content: "", genPrompt: prompt, genStatus: "failed", genError: (e as Error).message, timestamp: nowIso(), ...extra });
  }
  return id;
}

const messagesOf = (db: D1Database, sessionId: string) =>
  all(db, "SELECT * FROM ThumbnailMessage WHERE sessionId = ? ORDER BY timestamp, rowid", sessionId);

export const thumbnails = new Hono<AppEnv>()
  .get("/sessions", async (c) =>
    c.json(await all(c.env.DB, `SELECT s.*, c.name AS clientName,
      (SELECT MAX(timestamp) FROM ThumbnailMessage m WHERE m.sessionId = s.id) AS lastAt,
      (SELECT imageUrl FROM ThumbnailMessage m WHERE m.sessionId = s.id AND imageUrl IS NOT NULL ORDER BY timestamp DESC LIMIT 1) AS preview
      FROM ThumbnailSession s LEFT JOIN Client c ON c.id = s.clientId ORDER BY COALESCE(lastAt, s.createdAt) DESC`)),
  )
  .get("/sessions/:id", async (c) => {
    const session = await first(c.env.DB, "SELECT * FROM ThumbnailSession WHERE id = ?", c.req.param("id"));
    if (!session) return c.json({ error: "Not found" }, 404);
    return c.json({ session, messages: await messagesOf(c.env.DB, c.req.param("id")) });
  })
  .patch("/sessions/:id", async (c) => {
    await update(c.env.DB, "ThumbnailSession", c.req.param("id"), await c.req.json(), ["title", "clientId"]);
    return c.json({ ok: true });
  })
  .delete("/sessions/:id", async (c) => {
    await run(c.env.DB, "DELETE FROM ThumbnailSession WHERE id = ?", c.req.param("id"));
    return c.json({ ok: true });
  })
  .post("/chat", async (c) => {
    const { sessionId, clientId, content } = await c.req.json<{ sessionId?: string; clientId?: string; content: string }>();
    if (!content?.trim()) return c.json({ error: "Message is empty" }, 400);
    try {
      await getClaude(c.env.DB);
      let id = sessionId;
      if (!id) {
        id = await insert(c.env.DB, "ThumbnailSession", { clientId: clientId || null, title: content.trim().slice(0, 60), createdAt: nowIso() });
      }
      await insert(c.env.DB, "ThumbnailMessage", { sessionId: id, role: "user", content, timestamp: nowIso() });
      const rows = (await messagesOf(c.env.DB, id)) as unknown as Msg[];
      const session = await first<{ clientId: string | null }>(c.env.DB, "SELECT clientId FROM ThumbnailSession WHERE id = ?", id);
      const client = session?.clientId ? await first<{ name: string; channelSummary: string | null; contentStyle: string | null }>(c.env.DB, "SELECT name, channelSummary, contentStyle FROM Client WHERE id = ?", session.clientId) : null;
      const knowledge = await knowledgeBlock(c.env.DB, c.env.CACHE, "THUMBNAIL_GLOBAL");
      const system = [knowledge, SYSTEM, client && `This thumbnail is for the client "${client.name}". Channel context: ${client.channelSummary ?? ""} ${client.contentStyle ?? ""}`].filter(Boolean).join("\n\n");

      const text = await ask(c.env.DB, { system, messages: toContext(rows), effort: "medium", maxTokens: 4000 });
      let reply = text;
      let imagePrompt = "";
      try { ({ reply, imagePrompt } = extractJson<{ reply: string; imagePrompt: string }>(text)); } catch { /* plain text answer */ }
      await insert(c.env.DB, "ThumbnailMessage", { sessionId: id, role: "assistant", content: reply, genPrompt: imagePrompt || null, timestamp: nowIso() });

      const canGenerate = await isConfigured(c.env.DB, "higgsfield");
      if (imagePrompt && canGenerate) await startGeneration(c, id, imagePrompt);
      return c.json({ session: await first(c.env.DB, "SELECT * FROM ThumbnailSession WHERE id = ?", id), messages: await messagesOf(c.env.DB, id), imageGeneration: canGenerate });
    } catch (err) {
      return handleError(c, err);
    }
  })
  /** Poll a pending generation; when done, copy the image into KV (provider URLs expire). */
  .get("/messages/:id/status", async (c) => {
    const m = await first<{ id: string; genStatus: string | null; genRequestId: string | null }>(c.env.DB, "SELECT id, genStatus, genRequestId FROM ThumbnailMessage WHERE id = ?", c.req.param("id"));
    if (!m) return c.json({ error: "Not found" }, 404);
    if (m.genStatus === "pending" && m.genRequestId) {
      try {
        const s = await checkImage(c.env.DB, m.genRequestId);
        if (s.status === "completed" && s.imageUrl) {
          const url = await storeRemoteImage(c.env.CACHE, s.imageUrl);
          await run(c.env.DB, "UPDATE ThumbnailMessage SET genStatus = 'completed', imageUrl = ? WHERE id = ?", url, m.id);
        } else if (["failed", "nsfw", "canceled"].includes(s.status)) {
          await run(c.env.DB, "UPDATE ThumbnailMessage SET genStatus = 'failed', genError = ? WHERE id = ?", s.status === "nsfw" ? "Blocked by the image model's safety filter" : s.error ?? s.status, m.id);
        }
      } catch (e) {
        return handleError(c, e);
      }
    }
    return c.json(await first(c.env.DB, "SELECT * FROM ThumbnailMessage WHERE id = ?", m.id));
  })
  .post("/messages/:id/regenerate", async (c) => {
    const m = await first<{ sessionId: string; genPrompt: string | null }>(c.env.DB, "SELECT sessionId, genPrompt FROM ThumbnailMessage WHERE id = ?", c.req.param("id"));
    if (!m?.genPrompt) return c.json({ error: "Nothing to regenerate" }, 400);
    try {
      await startGeneration(c, m.sessionId, m.genPrompt, { parentId: c.req.param("id") });
      return c.json({ messages: await messagesOf(c.env.DB, m.sessionId) });
    } catch (err) { return handleError(c, err); }
  })
  .post("/messages/:id/variations", async (c) => {
    const m = await first<{ sessionId: string; genPrompt: string | null }>(c.env.DB, "SELECT sessionId, genPrompt FROM ThumbnailMessage WHERE id = ?", c.req.param("id"));
    if (!m?.genPrompt) return c.json({ error: "Nothing to vary" }, 400);
    try {
      const knowledge = await knowledgeBlock(c.env.DB, c.env.CACHE, "THUMBNAIL_GLOBAL");
      const text = await ask(c.env.DB, {
        system: `${knowledge}\n\nYou write nano-banana-pro thumbnail prompts (16:9, 4K, bold, high contrast, readable small). Return ONLY a JSON array of 3 strings.`,
        messages: [{ role: "user", content: `Write 3 distinct variations of this thumbnail prompt — vary composition, palette or expression while keeping the core idea:\n\n${m.genPrompt}` }],
        effort: "low", maxTokens: 3000,
      });
      const prompts = extractJson<string[]>(text).slice(0, 3);
      const group = uid();
      for (const p of prompts) await startGeneration(c, m.sessionId, p, { variantGroup: group, parentId: c.req.param("id") });
      return c.json({ messages: await messagesOf(c.env.DB, m.sessionId) });
    } catch (err) { return handleError(c, err); }
  })
  .patch("/messages/:id", async (c) => {
    const { rating } = await c.req.json<{ rating: number | null }>();
    await run(c.env.DB, "UPDATE ThumbnailMessage SET rating = ? WHERE id = ?", rating && rating >= 1 && rating <= 5 ? Math.round(rating) : null, c.req.param("id"));
    return c.json({ ok: true });
  })
  /** Save a text-overlay composite made in the browser canvas as a new image message. */
  .post("/messages/:id/overlay", async (c) => {
    const m = await first<{ sessionId: string; genPrompt: string | null }>(c.env.DB, "SELECT sessionId, genPrompt FROM ThumbnailMessage WHERE id = ?", c.req.param("id"));
    if (!m) return c.json({ error: "Not found" }, 404);
    const { dataUrl, text } = await c.req.json<{ dataUrl: string; text?: string }>();
    const { bytes, contentType } = dataUrlToBytes(dataUrl);
    const url = await storeImage(c.env.CACHE, bytes, contentType);
    await insert(c.env.DB, "ThumbnailMessage", {
      sessionId: m.sessionId, role: "assistant", content: "", imageUrl: url, genStatus: "completed", parentId: c.req.param("id"),
      genPrompt: m.genPrompt ? `${m.genPrompt} [with text overlay: "${text ?? ""}"]` : null, timestamp: nowIso(),
    });
    return c.json({ messages: await messagesOf(c.env.DB, m.sessionId) });
  });

export const images = new Hono<AppEnv>().get("/:key", async (c) => {
  const { value, metadata } = await c.env.CACHE.getWithMetadata<{ contentType?: string }>(c.req.param("key"), "arrayBuffer");
  if (!value) return c.json({ error: "Not found" }, 404);
  return new Response(value, { headers: { "content-type": metadata?.contentType ?? "image/png", "cache-control": "private, max-age=31536000, immutable" } });
});
