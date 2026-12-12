import { all, insert, run, today } from "./db";

interface ClientRow { id: string; setupFee: number; monthlyFee: number; startDate: string | null; status: string }

function addMonths(dateStr: string, n: number) {
  const [y, m, d] = dateStr.slice(0, 10).split("-").map(Number);
  const target = new Date(Date.UTC(y, m - 1 + n, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, lastDay));
  return target.toISOString().slice(0, 10);
}

/**
 * Keeps the Payment table in sync with clients (single source of truth):
 * - one SETUP payment due on the start date (if setupFee > 0)
 * - one MONTHLY payment per month from the start date through next month (active clients)
 * - PENDING payments past due become OVERDUE; future unpaid amounts follow the current fee
 */
export async function ensurePayments(db: D1Database) {
  const t = today();
  const horizon = addMonths(t, 1);
  const clients = await all<ClientRow>(db, "SELECT id, setupFee, monthlyFee, startDate, status FROM Client WHERE startDate IS NOT NULL");
  const existing = await all<{ clientId: string; type: string; dueDate: string }>(db, "SELECT clientId, type, dueDate FROM Payment");
  const have = new Set(existing.map((p) => `${p.clientId}|${p.type}|${p.dueDate}`));
  const hasSetup = new Set(existing.filter((p) => p.type === "SETUP").map((p) => p.clientId));

  for (const c of clients) {
    const start = c.startDate!.slice(0, 10);
    if (c.setupFee > 0 && !hasSetup.has(c.id)) {
      await insert(db, "Payment", { clientId: c.id, amount: c.setupFee, type: "SETUP", dueDate: start, status: "PENDING" });
    }
    if (c.status !== "ACTIVE" || !(c.monthlyFee > 0)) continue;
    for (let n = 0; n < 240; n++) {
      const due = addMonths(start, n);
      if (due > horizon) break;
      if (!have.has(`${c.id}|MONTHLY|${due}`)) {
        await insert(db, "Payment", { clientId: c.id, amount: c.monthlyFee, type: "MONTHLY", dueDate: due, status: "PENDING" });
      }
    }
    await run(db, "UPDATE Payment SET amount = ? WHERE clientId = ? AND type = 'MONTHLY' AND status != 'PAID' AND dueDate >= ?", c.monthlyFee, c.id, t);
  }
  // Churned clients: drop future unpaid monthly payments.
  await run(db, "DELETE FROM Payment WHERE type = 'MONTHLY' AND status != 'PAID' AND dueDate > ? AND clientId IN (SELECT id FROM Client WHERE status = 'CHURNED')", t);
  await run(db, "UPDATE Payment SET status = 'OVERDUE' WHERE status = 'PENDING' AND dueDate < ?", t);
  await run(db, "UPDATE Payment SET status = 'PENDING' WHERE status = 'OVERDUE' AND dueDate >= ?", t);
}
