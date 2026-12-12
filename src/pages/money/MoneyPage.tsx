import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Check, DollarSign, TrendingUp, Wallet } from "lucide-react";
import { PageHeader } from "../../components/PageHeader";
import { Avatar } from "../../components/Avatar";
import { Button, Card, Loading, Pill, Segmented, StatCard } from "../../components/ui";
import { ChartCard, GlassTooltip, Legend, SERIES, axisProps, gridProps, monthLabel } from "../../components/charts";
import { api } from "../../lib/api";
import { useApi } from "../../lib/useApi";
import { PAYMENT_COLORS, PLANS, compact, date, money } from "../../lib/format";
import type { Payment } from "../clients/types";

interface MoneyData {
  totals: { totalRevenue: number; mrr: number; projectedAnnual: number; teamCost: number; profit: number; margin: number; outstanding: number; revenueThisMonth: number; activeClients: number; collectionRate: number | null };
  breakdown: Array<{ id: string; name: string; thumbnail: string | null; planType: string; customPlanLabel: string | null; monthlyFee: number; setupFee: number; setupStatus: string; teamCost: number; profit: number; margin: number }>;
  history: Array<{ month: string; mrr: number; revenue: number; costs: number; collectionRate: number | null }>;
}
const pct = (n: number) => `${Math.round(n * 100)}%`;
const money$ = (v: number) => `$${compact(v)}`;

export default function MoneyPage() {
  const { data, reload } = useApi<MoneyData>("/money");
  const payments = useApi<Payment[]>("/payments");
  const [filter, setFilter] = useState<"DUE" | "ALL" | "PAID">("DUE");
  const today = new Date().toISOString().slice(0, 10);
  const shown = useMemo(() => (payments.data ?? []).filter((p) =>
    filter === "ALL" ? true : filter === "PAID" ? p.status === "PAID" : p.status !== "PAID",
  ).sort((a, b) => (filter === "DUE" ? a.dueDate.localeCompare(b.dueDate) : b.dueDate.localeCompare(a.dueDate))), [payments.data, filter]);

  if (!data) return <Loading />;
  const { totals, breakdown, history } = data;

  async function toggle(p: Payment) {
    await api(`/payments/${p.id}`, { method: "PATCH", body: { paid: p.status !== "PAID" } });
    payments.reload();
    reload();
  }

  return (
    <>
      <PageHeader title="Money" description="Every number here comes from your clients, payments and team — one source of truth." />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total revenue" value={money(totals.totalRevenue)} sub="All payments collected" icon={<DollarSign size={16} />} />
        <StatCard label="Current MRR" value={money(totals.mrr)} sub={`${totals.activeClients} active clients`} icon={<TrendingUp size={16} />} />
        <StatCard label="Projected annual" value={money(totals.projectedAnnual)} sub="MRR × 12" icon={<Wallet size={16} />} />
        <StatCard label="Monthly profit" value={money(totals.profit)} sub={`${pct(totals.margin)} margin · ${money(totals.teamCost)} team cost`}
          accent={totals.profit >= 0 ? undefined : "#FF453A"} />
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <ChartCard title="MRR growth" subtitle="Last 12 months" rows={history}
          columns={[{ key: "month", label: "Month", format: (v) => monthLabel(String(v)) }, { key: "mrr", label: "MRR", format: (v) => money(Number(v)) }]}>
          <ResponsiveContainer>
            <AreaChart data={history} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <defs><linearGradient id="mrrFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={SERIES(1)} stopOpacity={0.28} /><stop offset="100%" stopColor={SERIES(1)} stopOpacity={0} /></linearGradient></defs>
              <CartesianGrid {...gridProps} />
              <XAxis dataKey="month" tickFormatter={monthLabel} {...axisProps} />
              <YAxis tickFormatter={money$} width={48} {...axisProps} />
              <Tooltip content={<GlassTooltip format={money} labelFormat={monthLabel} />} cursor={{ stroke: "var(--border)" }} />
              <Area type="stepAfter" dataKey="mrr" name="MRR" stroke={SERIES(1)} strokeWidth={2} fill="url(#mrrFill)" activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--surface)" }} />
            </AreaChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Revenue vs costs" subtitle="Collected revenue vs team cost per month" rows={history}
          legend={<Legend items={[{ label: "Revenue", color: SERIES(1) }, { label: "Team cost", color: SERIES(2) }]} />}
          columns={[{ key: "month", label: "Month", format: (v) => monthLabel(String(v)) }, { key: "revenue", label: "Revenue", format: (v) => money(Number(v)) }, { key: "costs", label: "Team cost", format: (v) => money(Number(v)) }]}>
          <ResponsiveContainer>
            <BarChart data={history} barGap={2} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid {...gridProps} />
              <XAxis dataKey="month" tickFormatter={monthLabel} {...axisProps} />
              <YAxis tickFormatter={money$} width={48} {...axisProps} />
              <Tooltip content={<GlassTooltip format={money} labelFormat={monthLabel} />} cursor={{ fill: "var(--glass)" }} />
              <Bar dataKey="revenue" name="Revenue" fill={SERIES(1)} radius={[4, 4, 0, 0]} maxBarSize={18} />
              <Bar dataKey="costs" name="Team cost" fill={SERIES(2)} radius={[4, 4, 0, 0]} maxBarSize={18} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        <ChartCard className="lg:col-span-1" title="Collection rate" height={200}
          subtitle={totals.collectionRate == null ? "No payments due yet" : `${pct(totals.collectionRate)} of everything due has been collected`}
          rows={history} columns={[{ key: "month", label: "Month", format: (v) => monthLabel(String(v)) }, { key: "collectionRate", label: "Collected", format: (v) => (v == null ? "—" : `${v}%`) }]}>
          <ResponsiveContainer>
            <LineChart data={history} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid {...gridProps} />
              <XAxis dataKey="month" tickFormatter={monthLabel} {...axisProps} />
              <YAxis domain={[0, 100]} tickFormatter={(v) => `${v}%`} width={40} {...axisProps} />
              <Tooltip content={<GlassTooltip format={(v) => `${v}%`} labelFormat={monthLabel} />} cursor={{ stroke: "var(--border)" }} />
              <Line type="monotone" dataKey="collectionRate" name="Collected" stroke={SERIES(1)} strokeWidth={2} connectNulls dot={{ r: 3 }} activeDot={{ r: 5 }} />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>

        <Card className="lg:col-span-2" title="MRR breakdown" action={<span className="text-[13px] text-fg-2">Outstanding now: <b className="text-accent-orange">{money(totals.outstanding)}</b></span>}>
          {!breakdown.length ? <p className="text-[14px] text-fg-2">No active clients yet. <Link className="text-accent-blue" to="/clients">Add one</Link></p> : (
            <div className="overflow-x-auto">
              <table className="w-full text-[13px]">
                <thead><tr className="text-left text-fg-2"><th className="pb-2 font-medium">Client</th><th className="pb-2 font-medium">Plan</th><th className="pb-2 text-right font-medium">Monthly</th><th className="pb-2 font-medium pl-4">Setup fee</th><th className="pb-2 pl-4 text-right font-medium">Team cost</th><th className="pb-2 pl-4 text-right font-medium">Profit</th><th className="pb-2 pl-4 text-right font-medium">Margin</th></tr></thead>
                <tbody>
                  {breakdown.map((b) => (
                    <tr key={b.id} className="border-t-[0.5px] border-line">
                      <td className="py-2"><Link to={`/clients/${b.id}`} className="flex items-center gap-2 font-medium hover:text-accent-blue"><Avatar src={b.thumbnail} name={b.name} size={24} />{b.name}</Link></td>
                      <td className="py-2 text-fg-2">{b.planType === "CUSTOM" && b.customPlanLabel ? b.customPlanLabel : PLANS[b.planType]}</td>
                      <td className="py-2 text-right font-medium tabular-nums">{money(b.monthlyFee)}</td>
                      <td className="py-2 pl-4">{b.setupStatus === "none" ? <span className="text-fg-2">—</span> : <Pill color={b.setupStatus === "paid" ? PAYMENT_COLORS.PAID : PAYMENT_COLORS.PENDING}>{b.setupStatus === "paid" ? "Paid" : "Outstanding"}</Pill>}</td>
                      <td className="py-2 pl-4 text-right tabular-nums text-fg-2">{money(b.teamCost)}</td>
                      <td className="py-2 pl-4 text-right font-medium tabular-nums" style={{ color: b.profit < 0 ? "#FF453A" : undefined }}>{money(b.profit)}</td>
                      <td className="py-2 pl-4 text-right tabular-nums">{b.monthlyFee ? pct(b.margin) : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      <Card className="mt-5" title="Payment tracker" action={<Segmented value={filter} onChange={setFilter} options={[{ value: "DUE", label: "Unpaid" }, { value: "PAID", label: "Paid" }, { value: "ALL", label: "All" }]} />}>
        {!shown.length ? <p className="py-6 text-center text-[14px] text-fg-2">{filter === "DUE" ? "Nothing unpaid. Nice." : "No payments yet."}</p> : (
          <div className="max-h-[480px] overflow-auto">
            <table className="w-full text-[14px]">
              <thead className="sticky top-0 bg-surface/80 backdrop-blur"><tr className="text-left text-[13px] text-fg-2"><th className="py-2 font-medium">Client</th><th className="py-2 font-medium">Type</th><th className="py-2 text-right font-medium">Amount</th><th className="py-2 pl-6 font-medium">Due date</th><th className="py-2 font-medium">Status</th><th className="py-2" /></tr></thead>
              <tbody>
                {shown.map((p) => (
                  <tr key={p.id} className="border-t-[0.5px] border-line">
                    <td className="py-2.5 font-medium">{p.clientName}</td>
                    <td className="py-2.5 text-fg-2">{p.type === "SETUP" ? "Setup" : "Monthly"}</td>
                    <td className="py-2.5 text-right font-medium tabular-nums">{money(p.amount)}</td>
                    <td className="py-2.5 pl-6 text-fg-2">{date(p.dueDate)}</td>
                    <td className="py-2.5"><Pill color={PAYMENT_COLORS[p.status]}>{p.status === "PAID" ? `Paid ${date(p.paidDate)}` : p.status === "OVERDUE" ? "Overdue" : "Pending"}</Pill></td>
                    <td className="py-2.5 text-right">
                      {p.status === "PAID"
                        ? <Button size="sm" variant="ghost" onClick={() => toggle(p)}>Undo</Button>
                        : <Button size="sm" variant={p.dueDate <= today ? "primary" : "secondary"} onClick={() => toggle(p)}><Check size={13} />Mark paid</Button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
