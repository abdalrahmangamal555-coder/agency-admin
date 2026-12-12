import { Hono } from "hono";
import type { AppEnv } from "../env";
import { all, first, insert, run, update } from "../lib/db";

const ROLES = ["CHANNEL_MANAGER", "SHORT_FORM_EDITOR", "LONG_FORM_EDITOR", "THUMBNAIL_DESIGNER"];

export const team = new Hono<AppEnv>()
  .get("/", async (c) =>
    c.json(await all(c.env.DB, "SELECT t.*, c.name AS clientName FROM TeamMember t LEFT JOIN Client c ON c.id = t.clientId ORDER BY c.name COLLATE NOCASE, t.role")),
  )
  .post("/", async (c) => {
    const b = await c.req.json<{ clientId?: string; role: string; name: string; cost?: number }>();
    if (!b.name?.trim() || !ROLES.includes(b.role)) return c.json({ error: "Name and a valid role are required" }, 400);
    const id = await insert(c.env.DB, "TeamMember", { clientId: b.clientId || null, role: b.role, name: b.name.trim(), cost: Number(b.cost) || 0 });
    return c.json(await first(c.env.DB, "SELECT * FROM TeamMember WHERE id = ?", id), 201);
  })
  .patch("/:id", async (c) => {
    const b = await c.req.json<Record<string, unknown>>();
    if (b.cost !== undefined) b.cost = Number(b.cost) || 0;
    await update(c.env.DB, "TeamMember", c.req.param("id"), b, ["clientId", "role", "name", "cost"]);
    return c.json(await first(c.env.DB, "SELECT * FROM TeamMember WHERE id = ?", c.req.param("id")));
  })
  .delete("/:id", async (c) => {
    await run(c.env.DB, "DELETE FROM TeamMember WHERE id = ?", c.req.param("id"));
    return c.json({ ok: true });
  });
