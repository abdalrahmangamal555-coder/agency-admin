import Anthropic from "@anthropic-ai/sdk";
import { getSetting } from "./settings";

export class NotConfiguredError extends Error {
  constructor(public integration: string) {
    super(`${integration} is not configured`);
  }
}

export const DEFAULT_MODEL = "claude-opus-5-5";

export async function getClaude(db: D1Database) {
  const apiKey = await getSetting(db, "anthropic_api_key");
  if (!apiKey) throw new NotConfiguredError("claude");
  const model = (await getSetting(db, "anthropic_model")) || DEFAULT_MODEL;
  return { client: new Anthropic({ apiKey }), model };
}

export const WEB_TOOLS = [
  { type: "web_search_20260318", name: "web_search", max_uses: 5 },
  { type: "web_fetch_20260318", name: "web_fetch", max_uses: 5 },
] as const;

export interface AskOptions {
  system: string;
  messages: Anthropic.Beta.BetaMessageParam[];
  web?: boolean;
  tools?: Anthropic.Beta.BetaToolUnion[];
  /** Handler for client-side tools; returns the tool result text. */
  onTool?: (name: string, input: unknown) => Promise<string>;
  maxTokens?: number;
  effort?: "low" | "medium" | "high";
}

/** Calls Claude, handling server-tool pause_turn and client tool loops. Returns the final text. */
export async function ask(db: D1Database, opts: AskOptions): Promise<string> {
  const { client, model } = await getClaude(db);
  const messages = [...opts.messages];
  const tools = [...(opts.web ? WEB_TOOLS : []), ...(opts.tools ?? [])] as Anthropic.Beta.BetaToolUnion[];
  let text = "";
  for (let i = 0; i < 8; i++) {
    const res = await client.beta.messages.create({
      model,
      max_tokens: opts.maxTokens ?? 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: opts.effort ?? "medium" },
      system: opts.system,
      messages,
      ...(tools.length ? { tools } : {}),
    } as Anthropic.Beta.MessageCreateParamsNonStreaming);
    text = res.content
      .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
      .map((b) => b.text)
      .join("");
    if (res.stop_reason === "refusal") return text || "Sorry, I can't help with that request.";
    if (res.stop_reason === "pause_turn") {
      messages.push({ role: "assistant", content: res.content });
      continue;
    }
    if (res.stop_reason === "tool_use" && opts.onTool) {
      messages.push({ role: "assistant", content: res.content });
      const results: Anthropic.Beta.BetaToolResultBlockParam[] = [];
      for (const b of res.content) {
        if (b.type !== "tool_use") continue;
        try {
          results.push({ type: "tool_result", tool_use_id: b.id, content: await opts.onTool(b.name, b.input) });
        } catch (e) {
          results.push({ type: "tool_result", tool_use_id: b.id, content: String(e), is_error: true });
        }
      }
      messages.push({ role: "user", content: results });
      continue;
    }
    return text;
  }
  return text;
}

/** Extract the first JSON object/array from model text. */
export function extractJson<T>(text: string): T {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const src = fenced ? fenced[1] : text;
  const start = src.search(/[[{]/);
  const end = Math.max(src.lastIndexOf("}"), src.lastIndexOf("]"));
  if (start === -1 || end === -1) throw new Error("AI response did not contain JSON");
  return JSON.parse(src.slice(start, end + 1)) as T;
}
