import { getSetting } from "./settings";
import { NotConfiguredError } from "./ai";

const BASE = "https://api.higgsfield.ai";
export const DEFAULT_MODEL_PATH = "nano-banana-pro";

async function creds(db: D1Database) {
  const key = await getSetting(db, "higgsfield_api_key");
  const secret = await getSetting(db, "higgsfield_secret");
  if (!key || !secret) throw new NotConfiguredError("higgsfield");
  const path = ((await getSetting(db, "higgsfield_model_path")) || DEFAULT_MODEL_PATH).replace(/^\/+/, "");
  return { auth: `Key ${key}:${secret}`, path };
}

/** Submit a 16:9 4K generation. Returns the async request id. */
export async function submitImage(db: D1Database, prompt: string): Promise<string> {
  const { auth, path } = await creds(db);
  const res = await fetch(`${BASE}/${path}`, {
    method: "POST",
    headers: { Authorization: auth, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ prompt, aspect_ratio: "16:9", resolution: "4K", num_images: 1 }),
  });
  const body = (await res.json().catch(() => ({}))) as { request_id?: string; detail?: unknown };
  if (!res.ok || !body.request_id) throw new Error(`Higgsfield: ${typeof body.detail === "string" ? body.detail : JSON.stringify(body.detail ?? res.status)}`);
  return body.request_id;
}

export interface GenStatus { status: string; imageUrl?: string; error?: string }

export async function checkImage(db: D1Database, requestId: string): Promise<GenStatus> {
  const { auth } = await creds(db);
  const res = await fetch(`${BASE}/requests/${requestId}/status`, { headers: { Authorization: auth, accept: "application/json" } });
  const body = (await res.json().catch(() => ({}))) as { status?: string; images?: Array<{ url: string }>; error?: string; detail?: string };
  if (!res.ok) return { status: "failed", error: body.detail ?? `HTTP ${res.status}` };
  return { status: body.status ?? "unknown", imageUrl: body.images?.[0]?.url, error: body.error };
}

/** Verifies credentials: an unknown request id answers 404 with valid credentials and 401 without. */
export async function testHiggsfield(db: D1Database) {
  const { auth } = await creds(db);
  const res = await fetch(`${BASE}/requests/00000000-0000-0000-0000-000000000000/status`, { headers: { Authorization: auth } });
  if (res.status === 401 || res.status === 403) throw new Error("Invalid Higgsfield key or secret");
  return true;
}
