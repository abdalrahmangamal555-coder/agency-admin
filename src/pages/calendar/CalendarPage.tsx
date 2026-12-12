import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, CircleDollarSign, Clock, AlertCircle } from "lucide-react";
import { PageHeader } from "../../components/PageHeader";
import { Button, Loading, StatCard } from "../../components/ui";
import { api } from "../../lib/api";
import { useApi } from "../../lib/useApi";
import { PAYMENT_COLORS, money } from "../../lib/format";
import { cn } from "../../lib/cn";
import type { Payment } from "../clients/types";

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default function CalendarPage() {
  const now = new Date();
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const days = new Date(ym.y, ym.m + 1, 0).getDate();
  const from = iso(ym.y, ym.m, 1), to = iso(ym.y, ym.m, days);
  const { data, setData } = useApi<Payment[]>(`/payments?from=${from}&to=${to}`);
  const todayIso = iso(now.getFullYear(), now.getMonth(), now.getDate());

  const byDay = useMemo(() => {
    const map = new Map<string, Payment[]>();
    for (const p of data ?? []) map.set(p.dueDate, [...(map.get(p.dueDate) ?? []), p]);
    return map;
  }, [data]);

  const collected = (data ?? []).filter((p) => p.status === "PAID").reduce((a, p) => a + p.amount, 0);
  const pending = (data ?? []).filter((p) => p.status === "PENDING").reduce((a, p) => a + p.amount, 0);
  const overdue = (data ?? []).filter((p) => p.status === "OVERDUE").reduce((a, p) => a + p.amount, 0);
  const expected = (data ?? []).reduce((a, p) => a + p.amount, 0);

  async function toggle(p: Payment) {
    const paid = p.status !== "PAID";
    // Optimistic: flip immediately, server recomputes PENDING/OVERDUE when un-marking.
    setData((list) => list?.map((x) => (x.id === p.id ? { ...x, status: paid ? "PAID" : x.dueDate < todayIso ? "OVERDUE" : "PENDING" } : x)) ?? null);
    const updated = await api<Payment>(`/payments/${p.id}`, { method: "PATCH", body: { paid } });
    setData((list) => list?.map((x) => (x.id === p.id ? { ...x, ...updated, clientName: x.clientName } : x)) ?? null);
  }

  const lead = (new Date(ym.y, ym.m, 1).getDay() + 6) % 7; // Monday-first offset
  const cells = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  const shift = (d: number) => setYm(({ y, m }) => { const t = new Date(y, m + d, 1); return { y: t.getFullYear(), m: t.getMonth() }; });
  const label = new Date(ym.y, ym.m, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" });

  return (
    <>
      <PageHeader title="Calendar" description="When to collect each payment, from whom and how much. Click a client to mark it collected." />
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Cash collected" value={money(collected)} sub={`of ${money(expected)} expected in ${label.split(" ")[0]}`} accent={PAYMENT_COLORS.PAID} icon={<CircleDollarSign size={16} />} />
        <StatCard label="Still to collect" value={money(pending)} sub="Not yet due" icon={<Clock size={16} />} />
        <StatCard label="Overdue" value={money(overdue)} sub="Past due date" accent={overdue ? PAYMENT_COLORS.OVERDUE : undefined} icon={<AlertCircle size={16} />} />
      </div>

      <section className="glass mt-5 rounded-card p-5">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-[20px]">{label}</h3>
          <div className="flex items-center gap-1">
            <Button size="sm" variant="ghost" onClick={() => setYm({ y: now.getFullYear(), m: now.getMonth() })}>Today</Button>
            <Button size="sm" variant="ghost" aria-label="Previous month" onClick={() => shift(-1)}><ChevronLeft size={16} /></Button>
            <Button size="sm" variant="ghost" aria-label="Next month" onClick={() => shift(1)}><ChevronRight size={16} /></Button>
          </div>
        </div>
        {!data ? <Loading /> : (
          <div className="grid grid-cols-7 overflow-hidden rounded-md border-[0.5px] border-line">
            {WEEKDAYS.map((d) => <div key={d} className="hairline-b bg-glass px-2 py-2 text-center text-[12px] font-medium text-fg-2">{d}</div>)}
            {cells.map((d, i) => {
              const key = d ? iso(ym.y, ym.m, d) : `x${i}`;
              const list = d ? byDay.get(key) ?? [] : [];
              return (
                <div key={key} className={cn("min-h-[104px] border-line p-1.5", i % 7 !== 6 && "border-r-[0.5px]", i < cells.length - 7 && "border-b-[0.5px]", !d && "bg-glass/40")}>
                  {d && <div className={cn("mb-1 grid size-6 place-items-center rounded-full text-[12px] tabular-nums", key === todayIso ? "bg-accent-blue font-semibold text-white" : "text-fg-2")}>{d}</div>}
                  <div className="space-y-1">
                    {list.map((p) => {
                      const c = PAYMENT_COLORS[p.status];
                      return (
                        <button key={p.id} onClick={() => toggle(p)} title={`${p.clientName} · ${money(p.amount)} · ${p.type === "SETUP" ? "Setup fee" : "Monthly"} · click to mark ${p.status === "PAID" ? "unpaid" : "collected"}`}
                          className="flex w-full items-center gap-1.5 rounded-[7px] px-1.5 py-1 text-left text-[12px] transition hover:brightness-125"
                          style={{ background: `${c}24`, color: c }}>
                          <span className="size-1.5 shrink-0 rounded-full" style={{ background: c }} />
                          <span className="min-w-0 flex-1 truncate font-medium text-fg">{p.clientName}</span>
                          <span className="tabular-nums">{money(p.amount)}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
        <div className="mt-3 flex gap-4 text-[12px] text-fg-2">
          {Object.entries({ PAID: "Collected", PENDING: "Upcoming", OVERDUE: "Overdue" }).map(([k, l]) => (
            <span key={k} className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full" style={{ background: PAYMENT_COLORS[k] }} />{l}</span>
          ))}
        </div>
      </section>
    </>
  );
}
