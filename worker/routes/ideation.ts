import { Hono } from "hono";
import type Anthropic from "@anthropic-ai/sdk";
import type { AppEnv } from "../env";
import { ask, getClaude } from "../lib/ai";
import { all, first, insert, nowIso, run, update } from "../lib/db";
import { handleError } from "../lib/http";
import { knowledgeBlock } from "../lib/knowledge";
import { CLIENT_TOOLS, runClientTool } from "../lib/clientTools";

const BASE = `You are an expert content strategist specializing in personal-brand growth on YouTube and social media. You help ideate video titles, thumbnail concepts, content angles, hooks, and growth strategies. You remember everything in this thread and build on previous insights. When given a YouTube URL, analyze its content strategy and extract learnings.

Rules:
- When analyzing a channel's videos for ideation, use ONLY long-form videos: 4 minutes or longer. Never treat the Shorts tab as the definition; classify by duration.
- You can look things up yourself: use web_search / web_fetch for anything current, get_channel_long_form_videos for a channel's latest long-form uploads, and list_clients / get_client to answer questions about the agency's actual clients.
- Be concrete and punchy. Use markdown (short headings, lists) when it helps.`;

export const ideation = new Hono<AppEnv>()
  .get("/threads", async (c) => {
    const q = c.req.query("q");
    const rows = await all(c.env.DB,
      `SELECT t.*, c.name AS clientName, (SELECT MAX(timestamp) FROM IdeationMessage m WHERE m.threadId = t.id) AS lastAt
       FROM IdeationThread t LEFT JOIN Client c ON c.id = t.clientId
       WHERE (? IS NULL OR t.title LIKE ? OR EXISTS (SELECT 1 FROM IdeationMessage m WHERE m.threadId = t.id AND m.content LIKE ?))
       ORDER BY COALESCE(lastAt, t.createdAt) DESC`,
      q ?? null, `%${q}%`, `%${q}%`);
    return c.json(rows);
  })
  .get("/threads/:id", async (c) => {
    const id = c.req.param("id");
    const thread = await first(c.env.DB, "SELECT * FROM IdeationThread WHERE id = ?", id);
    if (!thread) return c.json({ error: "Not found" }, 404);
    const messages = await all(c.env.DB, "SELECT * FROM IdeationMessage WHERE threadId = ? ORDER BY timestamp", id);
    return c.json({ thread, messages });
  })
  .patch("/threads/:id", async (c) => {
    await update(c.env.DB, "IdeationThread", c.req.param("id"), await c.req.json(), ["title", "clientId"]);
    return c.json({ ok: true });
  })
  .delete("/threads/:id", async (c) => {
    await run(c.env.DB, "DELETE FROM IdeationThread WHERE id = ?", c.req.param("id"));
    return c.json({ ok: true });
  })
  /** Send a message. Creates the thread on the first message. */
  .post("/chat", async (c) => {
    const { threadId, clientId, content } = await c.req.json<{ threadId?: string; clientId?: string; content: string }>();
    if (!content?.trim()) return c.json({ error: "Message is empty" }, 400);
    try {
      await getClaude(c.env.DB); // fail fast before saving anything if AI isn't configured
      let id = threadId;
      if (!id) {
        const title = content.trim().replace(/\s+/g, " ").slice(0, 60) + (content.length > 60 ? "…" : "");
        id = await insert(c.env.DB, "IdeationThread", { title, clientId: clientId || null, createdAt: nowIso() });
      }
      await insert(c.env.DB, "IdeationMessage", { threadId: id, role: "user", content, timestamp: nowIso() });
      const history = await all<{ role: "user" | "assistant"; content: string }>(c.env.DB, "SELECT role, content FROM IdeationMessage WHERE threadId = ? ORDER BY timestamp", id);

      const knowledge = await knowledgeBlock(c.env.DB, c.env.CACHE, "VIDEO_GLOBAL");
      const thread = await first<{ clientId: string | null }>(c.env.DB, "SELECT clientId FROM IdeationThread WHERE id = ?", id);
      const tagged = thread?.clientId ? await first<{ name: string }>(c.env.DB, "SELECT name FROM Client WHERE id = ?", thread.clientId) : null;
      const system = [knowledge, BASE, tagged && `This thread is tagged to the client "${tagged.name}". Use get_client to load their context when relevant.`].filter(Boolean).join("\n\n");

      const reply = await ask(c.env.DB, {
        system,
        messages: history.map((m) => ({ role: m.role, content: m.content })) as Anthropic.Beta.BetaMessageParam[],
        web: true,
        tools: CLIENT_TOOLS,
        onTool: (name, input) => runClientTool(c.env.DB, name, input),
        effort: "medium",
      });
      await insert(c.env.DB, "IdeationMessage", { threadId: id, role: "assistant", content: reply || "(no response)", timestamp: nowIso() });
      const messages = await all(c.env.DB, "SELECT * FROM IdeationMessage WHERE threadId = ? ORDER BY timestamp", id);
      const t = await first(c.env.DB, "SELECT * FROM IdeationThread WHERE id = ?", id);
      return c.json({ thread: t, messages });
    } catch (err) {
      return handleError(c, err);
    }
  });
