import type { Context } from "hono";
import { NotConfiguredError } from "./ai";

export function handleError(c: Context, err: unknown) {
  if (err instanceof NotConfiguredError) return c.json({ error: "not_configured", integration: err.integration }, 409);
  console.error(err);
  return c.json({ error: err instanceof Error ? err.message : String(err) }, 500);
}
