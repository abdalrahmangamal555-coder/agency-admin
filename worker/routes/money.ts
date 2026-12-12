import { Hono } from "hono";
import type { AppEnv } from "../env";
import { all, today } from "../lib/db";
import { ensurePayments } from "../lib/payments";

interface C { id: string; name: string; planType: string; customPlanLabel: string | null; monthlyFee: number; setupFee: number; startDate: string | null; status: string; churnedAt: string | null; channelThumbnail: string | null }
interface P { clientId: string; amount: number; type: string; dueDate: string; paidDate: string | null; status: string }

const monthKey = (d: string) => d.slice(0, 7);
function lastMonths(n: number) {
  const out: string[] = [];
  const d = new Date();
  d.setUTCDate(1);
  for (let i = n - 1; i >= 0; i--) {
    const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 1));
    out.push(x.toISOString().slice(0, 7));
  }
  return out;
}

/** All Money numbers derive from Client, Payment and TeamMember rows — nothing is stored twice. */
export const money = new Hono<AppEnv>().get("/", async (c) => {
  await ensurePayments(c.env.DB);
  const [clients, payments, team] = await Promise.all([
    all<C>(c.env.DB, "SELECT id, name, planType, customPlanLabel, monthlyFee, setupFee, startDate, status, churnedAt, channelThumbnail FROM Client"),
    all<P>(c.env.DB, "SELECT clientId, amount, type, dueDate, paidDate, status FROM Payment"),
    all<{ clientId: string | null; cost: number }>(c.env.DB, "SELECT clientId, cost FROM TeamMember"),
  ]);
  const t = today();
  const costBy = new Map<string, number>();
  for (const m of team) if (m.clientId) costBy.set(m.clientId, (costBy.get(m.clientId) ?? 0) + m.cost);

  const active = clients.filter((x) => x.status === "ACTIVE");
  const mrr = active.reduce((s, x) => s + x.monthlyFee, 0);
  const teamCost = active.reduce((s, x) => s + (costBy.get(x.id) ?? 0), 0);
  const paid = payments.filter((p) => p.status === "PAID");
  const totalRevenue = paid.reduce((s, p) => s + p.amount, 0);
  const outstanding = payments.filter((p) => p.status !== "PAID" && p.dueDate <= t).reduce((s, p) => s + p.amount, 0);
  const thisMonth = monthKey(t);
  const revenueThisMonth = paid.filter((p) => p.paidDate && monthKey(p.paidDate) === thisMonth).reduce((s, p) => s + p.amount, 0);

  const breakdown = active.map((x) => {
    const setup = payments.find((p) => p.clientId === x.id && p.type === "SETUP");
    const cost = costBy.get(x.id) ?? 0;
    return {
      id: x.id, name: x.name, thumbnail: x.channelThumbnail, planType: x.planType, customPlanLabel: x.customPlanLabel,
      monthlyFee: x.monthlyFee, setupFee: x.setupFee,
      setupStatus: !setup ? "none" : setup.status === "PAID" ? "paid" : "outstanding",
      teamCost: cost, profit: x.monthlyFee - cost, margin: x.monthlyFee ? (x.monthlyFee - cost) / x.monthlyFee : 0,
    };
  }).sort((a, b) => b.monthlyFee - a.monthlyFee);

  // Monthly history (last 12 months)
  const months = lastMonths(12);
  const activeIn = (x: C, m: string) => !!x.startDate && monthKey(x.startDate) <= m && (x.status === "ACTIVE" || (x.churnedAt ? monthKey(x.churnedAt) > m : false));
  const history = months.map((m) => {
    const act = clients.filter((x) => activeIn(x, m));
    const due = payments.filter((p) => monthKey(p.dueDate) === m && p.dueDate <= t);
    const dueAmt = due.reduce((s, p) => s + p.amount, 0);
    const collected = due.filter((p) => p.status === "PAID").reduce((s, p) => s + p.amount, 0);
    return {
      month: m,
      mrr: act.reduce((s, x) => s + x.monthlyFee, 0),
      revenue: paid.filter((p) => p.paidDate && monthKey(p.paidDate) === m).reduce((s, p) => s + p.amount, 0),
      costs: act.reduce((s, x) => s + (costBy.get(x.id) ?? 0), 0),
      collectionRate: dueAmt ? Math.round((collected / dueAmt) * 100) : null,
    };
  });
  const dueSoFar = payments.filter((p) => p.dueDate <= t);
  const dueSoFarAmt = dueSoFar.reduce((s, p) => s + p.amount, 0);

  return c.json({
    totals: {
      totalRevenue, mrr, projectedAnnual: mrr * 12, teamCost, profit: mrr - teamCost,
      margin: mrr ? (mrr - teamCost) / mrr : 0, outstanding, revenueThisMonth,
      activeClients: active.length, totalClients: clients.length,
      collectionRate: dueSoFarAmt ? dueSoFar.filter((p) => p.status === "PAID").reduce((s, p) => s + p.amount, 0) / dueSoFarAmt : null,
    },
    breakdown,
    history,
  });
});
