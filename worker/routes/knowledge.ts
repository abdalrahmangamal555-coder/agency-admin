import { Hono } from "hono";
import type { AppEnv } from "../env";
import { ask, extractJson, getClaude } from "../lib/ai";
import { all, first, insert, nowIso, run, uid } from "../lib/db";
import { handleError } from "../lib/http";
import { LARGE_INPUT, knowledgeBlock, loadEntries, type Scope } from "../lib/knowledge";
import { setSetting } from "../lib/settings";

const SCOPES: Scope[] = ["THUMBNAIL_GLOBAL", "VIDEO_GLOBAL", "CLIENT_TITLES", "CLIENT_IDEAS"];
const PREVIEW = 6000;
/** Claude's window is 1M tokens; keep a single training message comfortably inside it. */
const MAX_SEND = 1_500_000;

const TOPIC = {
  THUMBNAIL_GLOBAL: { what: "YouTube thumbnail design", groups: "composition, color theory, text rules, faces & emotion, contrast & readability, emotional triggers, branding" },
  VIDEO_GLOBAL: { what: "YouTube video ideation, titles, hooks and viral content strategy", groups: "idea selection, titles, hooks, packaging, storytelling & retention, emotional triggers, formats, audience psychology" },
  CLIENT_TITLES: { what: "this specific client's preferred video titles", groups: "tone & voice, structure, length, words to use, words to avoid, examples they liked" },
  CLIENT_IDEAS: { what: "this specific client's preferred video ideas", groups: "topics they want, angles, formats, what to avoid, examples they liked" },
} as const;

const summaryKey = (scope: string, clientId?: string | null) => `knowledge_summary:${scope}${clientId ? `:${clientId}` : ""}`;

export const knowledge = new Hono<AppEnv>()
  .get("/", async (c) => {
    const scope = c.req.query("scope") as Scope;
    const clientId = c.req.query("clientId") || null;
    if (!SCOPES.includes(scope)) return c.json({ error: "Invalid scope" }, 400);
    const rows = await all<{ id: string; userInput: string | null; userInputKey: string | null; inputSize: number | null; learnedPrinciple: string | null; aiReply: string | null; timestamp: string }>(c.env.DB,
      `SELECT id, substr(userInput, 1, ${PREVIEW}) AS userInput, userInputKey, COALESCE(inputSize, length(userInput)) AS inputSize, learnedPrinciple, aiReply, timestamp
       FROM KnowledgeEntry WHERE scope = ? AND (? IS NULL OR clientId = ?) ORDER BY timestamp`, scope, clientId, clientId);
    const preview = await Promise.all(rows.map(async (r) => ({
      ...r,
      userInput: r.userInput ?? (r.userInputKey ? ((await c.env.CACHE.get(r.userInputKey)) ?? "").slice(0, PREVIEW) : ""),
      truncated: (r.inputSize ?? 0) > PREVIEW,
    })));
    return c.json(preview);
  })
  .get("/entry/:id", async (c) => {
    const r = await first<{ userInput: string | null; userInputKey: string | null }>(c.env.DB, "SELECT userInput, userInputKey FROM KnowledgeEntry WHERE id = ?", c.req.param("id"));
    if (!r) return c.json({ error: "Not found" }, 404);
    return c.json({ userInput: r.userInput ?? (r.userInputKey ? await c.env.CACHE.get(r.userInputKey) : "") });
  })
  .delete("/entry/:id", async (c) => {
    const r = await first<{ userInputKey: string | null }>(c.env.DB, "SELECT userInputKey FROM KnowledgeEntry WHERE id = ?", c.req.param("id"));
    if (r?.userInputKey) await c.env.CACHE.delete(r.userInputKey);
    await run(c.env.DB, "DELETE FROM KnowledgeEntry WHERE id = ?", c.req.param("id"));
    return c.json({ ok: true });
  })
  /** One training exchange: store the input, have the AI confirm and restate what it learned. */
  .post("/train", async (c) => {
    const { scope, clientId, content } = await c.req.json<{ scope: Scope; clientId?: string; content: string }>();
    if (!SCOPES.includes(scope) || !content?.trim()) return c.json({ error: "Scope and content are required" }, 400);
    if (scope.startsWith("CLIENT_") && !clientId) return c.json({ error: "clientId is required for client training" }, 400);
    try {
      await getClaude(c.env.DB);
      const t = TOPIC[scope];
      const existing = await knowledgeBlock(c.env.DB, c.env.CACHE, scope, clientId);
      const sent = content.length > MAX_SEND ? `${content.slice(0, MAX_SEND)}\n\n[...training material continues; ${content.length - MAX_SEND} more characters stored]` : content;
      const text = await ask(c.env.DB, {
        system: `${existing}\n\nYou are being trained by a content agency on ${t.what}. The user will paste examples, principles, references or explanations — sometimes very long. Read all of it, then:
1. Confirm in 1-3 sentences what you learned (reference the material specifically).
2. Restate the extracted principle(s) as crisp, reusable rules.
Return ONLY JSON: {"reply": "your confirmation (markdown ok)", "principle": "the extracted principle(s), one rule per line, no preamble"}`,
        messages: [{ role: "user", content: sent }],
        effort: "medium",
        maxTokens: 8000,
      });
      let reply = text;
      let principle = text;
      try { ({ reply, principle } = extractJson<{ reply: string; principle: string }>(text)); } catch { /* keep raw */ }

      const large = content.length > LARGE_INPUT;
      const key = large ? `knowledge:${uid()}` : null;
      if (key) await c.env.CACHE.put(key, content);
      const id = await insert(c.env.DB, "KnowledgeEntry", {
        scope, clientId: clientId || null, userInput: large ? null : content, userInputKey: key, inputSize: content.length,
        learnedPrinciple: principle, aiReply: reply, timestamp: nowIso(),
      });
      await setSetting(c.env.DB, summaryKey(scope, clientId), null); // summary is stale now
      return c.json(await first(c.env.DB, `SELECT id, substr(userInput, 1, ${PREVIEW}) AS userInput, inputSize, learnedPrinciple, aiReply, timestamp FROM KnowledgeEntry WHERE id = ?`, id));
    } catch (err) {
      return handleError(c, err);
    }
  })
  /** "View Current Knowledge": AI summary of everything in the scope, grouped by topic. */
  .post("/summary", async (c) => {
    const { scope, clientId } = await c.req.json<{ scope: Scope; clientId?: string }>();
    try {
      const entries = await loadEntries(c.env.DB, scope, clientId);
      if (!entries.length) return c.json({ summary: "", count: 0 });
      const block = await knowledgeBlock(c.env.DB, c.env.CACHE, scope, clientId);
      const t = TOPIC[scope];
      const summary = await ask(c.env.DB, {
        system: `You organize an agency's trained knowledge about ${t.what}.`,
        messages: [{ role: "user", content: `${block}\n\nSummarize ALL of the knowledge above as a clean reference, grouped by topic (${t.groups}; add other groups if needed). Use markdown: a short heading per group and tight bullet points. Merge duplicates, keep specifics and examples. No preamble.` }],
        effort: "medium",
        maxTokens: 8000,
      });
      await setSetting(c.env.DB, summaryKey(scope, clientId), summary);
      return c.json({ summary, count: entries.length });
    } catch (err) {
      return handleError(c, err);
    }
  })
  /** "Reset Knowledge": clear the scope (and its cached summary). */
  .delete("/", async (c) => {
    const scope = c.req.query("scope") as Scope;
    const clientId = c.req.query("clientId") || null;
    if (!SCOPES.includes(scope)) return c.json({ error: "Invalid scope" }, 400);
    const keys = await all<{ userInputKey: string }>(c.env.DB, "SELECT userInputKey FROM KnowledgeEntry WHERE scope = ? AND (? IS NULL OR clientId = ?) AND userInputKey IS NOT NULL", scope, clientId, clientId);
    for (const k of keys) await c.env.CACHE.delete(k.userInputKey);
    await run(c.env.DB, "DELETE FROM KnowledgeEntry WHERE scope = ? AND (? IS NULL OR clientId = ?)", scope, clientId, clientId);
    await setSetting(c.env.DB, summaryKey(scope, clientId), null);
    return c.json({ ok: true });
  });
