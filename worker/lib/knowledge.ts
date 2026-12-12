import { all } from "./db";
import { getSetting } from "./settings";

export type Scope = "THUMBNAIL_GLOBAL" | "VIDEO_GLOBAL" | "CLIENT_TITLES" | "CLIENT_IDEAS";

/** Inline the raw training text while total knowledge stays under this many characters. */
const RAW_BUDGET = 400_000;

interface Entry { userInput: string | null; userInputKey: string | null; learnedPrinciple: string | null; timestamp: string }

export async function loadEntries(db: D1Database, scope: Scope, clientId?: string | null) {
  return all<Entry & { id: string }>(db,
    `SELECT id, userInput, userInputKey, learnedPrinciple, timestamp FROM KnowledgeEntry
     WHERE scope = ? AND (? IS NULL OR clientId = ?) ORDER BY timestamp ASC`,
    scope, clientId ?? null, clientId ?? null);
}

/**
 * The knowledge block injected at the top of a system prompt.
 * Always includes every learned principle; includes the raw training inputs too while they fit the budget,
 * otherwise falls back to the cached topic summary (see "View Current Knowledge") plus the principles.
 */
export async function knowledgeBlock(db: D1Database, cache: KVNamespace, scope: Scope, clientId?: string | null) {
  const entries = await loadEntries(db, scope, clientId);
  if (!entries.length) return "";
  const principles = entries.filter((e) => e.learnedPrinciple).map((e, i) => `${i + 1}. ${e.learnedPrinciple}`).join("\n");

  let raw = "";
  let size = principles.length;
  for (const e of entries) {
    const text = e.userInput ?? (e.userInputKey ? await cache.get(e.userInputKey) : null) ?? "";
    if (size + text.length > RAW_BUDGET) { raw = ""; break; }
    raw += `\n---\n${text}`;
    size += text.length;
  }
  const summary = !raw ? await getSetting(db, `knowledge_summary:${scope}${clientId ? `:${clientId}` : ""}`) : null;

  const label = { THUMBNAIL_GLOBAL: "THUMBNAIL", VIDEO_GLOBAL: "VIDEO & IDEATION", CLIENT_TITLES: "THIS CLIENT'S TITLE", CLIENT_IDEAS: "THIS CLIENT'S IDEA" }[scope];
  return [
    `=== TRAINED ${label} KNOWLEDGE (from the agency's training sessions — follow it) ===`,
    principles && `Learned principles:\n${principles}`,
    summary && `Summary of all training:\n${summary}`,
    raw && `Original training material:${raw}`,
    `=== END TRAINED KNOWLEDGE ===`,
  ].filter(Boolean).join("\n\n");
}

/** D1 rows top out around 2 MB; very large training inputs go to KV and are referenced by key. */
export const LARGE_INPUT = 900_000;
