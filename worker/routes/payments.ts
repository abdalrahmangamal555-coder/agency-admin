import { Hono } from "hono";
import type { AppEnv } from "../env";
import { all, first, run, today } from "../lib/db";
import { ensurePayments } from "../lib/payments";

export const payments = new Hono<AppEnv>()
  .get("/", async (c) => {
    await ensurePayments(c.env.DB);
    const from = c.req.query("from");
    const to = c.req.query("to");
    const rows = await all(c.env.DB,
      `SELECT p.*, c.name AS clientName, c.channelThumbnail FROM Payment p JOIN Client c ON c.id = p.clientId
       WHERE (? IS NULL OR p.dueDate >= ?) AND (? IS NULL OR p.dueDate <= ?) ORDER BY p.dueDate DESC`,
      from ?? null, from ?? null, to ?? null, to ?? null);
    return c.json(rows);
  })
  /** Mark paid / unpaid. Unpaid recomputes PENDING vs OVERDUE from the due date. */
  .patch("/:id", async (c) => {
    const id = c.req.param("id");
    const { paid } = await c.req.json<{ paid: boolean }>();
    if (paid) await run(c.env.DB, "UPDATE Payment SET status = 'PAID', paidDate = ? WHERE id = ?", today(), id);
    else await run(c.env.DB, "UPDATE Payment SET status = CASE WHEN dueDate < ? THEN 'OVERDUE' ELSE 'PENDING' END, paidDate = NULL WHERE id = ?", today(), id);
    return c.json(await first(c.env.DB, "SELECT * FROM Payment WHERE id = ?", id));
  });
