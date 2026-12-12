import { Hono } from "hono";
import type { AppEnv } from "../env";
import { all, first, insert, run, update } from "../lib/db";

const STATUSES = ["TO_CONTACT", "CONTACTED", "IN_TALKS", "CLOSED", "LOST"];
const FIELDS = ["name", "channelUrl", "notes", "status", "upfrontCash", "monthlyRecurring"];
const clean = (b: Record<string, unknown>) => {
  if (b.upfrontCash !== undefined) b.upfrontCash = Number(b.upfrontCash) || 0;
  if (b.monthlyRecurring !== undefined) b.monthlyRecurring = Number(b.monthlyRecurring) || 0;
  if (b.status !== undefined && !STATUSES.includes(String(b.status))) delete b.status;
  return b;
};

export const leads = new Hono<AppEnv>()
  .get("/", async (c) => c.json(await all(c.env.DB, "SELECT * FROM Lead ORDER BY createdAt DESC")))
  .post("/", async (c) => {
    const b = clean(await c.req.json<Record<string, unknown>>());
    if (!String(b.name ?? "").trim()) return c.json({ error: "Name is required" }, 400);
    const data = Object.fromEntries(FIELDS.filter((k) => b[k] !== undefined).map((k) => [k, b[k]]));
    const id = await insert(c.env.DB, "Lead", data);
    return c.json(await first(c.env.DB, "SELECT * FROM Lead WHERE id = ?", id), 201);
  })
  .patch("/:id", async (c) => {
    await update(c.env.DB, "Lead", c.req.param("id"), clean(await c.req.json()), FIELDS);
    return c.json(await first(c.env.DB, "SELECT * FROM Lead WHERE id = ?", c.req.param("id")));
  })
  .delete("/:id", async (c) => {
    await run(c.env.DB, "DELETE FROM Lead WHERE id = ?", c.req.param("id"));
    return c.json({ ok: true });
  });
