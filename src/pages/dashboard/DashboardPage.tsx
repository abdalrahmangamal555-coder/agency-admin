import { useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, Check, CircleDollarSign, Plus, ShieldCheck, TrendingUp, Trash2, Users, Wallet } from "lucide-react";
import { PageHeader } from "../../components/PageHeader";
import { Avatar } from "../../components/Avatar";
import { Card, EmptyState, Input, Loading, Pill, StatCard, Button } from "../../components/ui";
import { api } from "../../lib/api";
import { useApi } from "../../lib/useApi";
import { compact, money, stageOf } from "../../lib/format";
import { cn } from "../../lib/cn";
import type { Client } from "../clients/types";

interface Totals { mrr: number; activeClients: number; totalClients: number; revenueThisMonth: number; outstanding: number }
interface Objective { id: string; text: string; done: number; clientId: string | null; clientName: string | null }
interface Guarantee { id: string; name: string; channelThumbnail: string | null; startDate: string; day: number; viewsChange: number | null; status: "OK" | "APPROACHING" | "PAST" }

const GUARANTEE_COLORS = { OK: "#30D158", APPROACHING: "#FF9F0A", PAST: "#FF453A" };

export default function DashboardPage() {
  const money$ = useApi<{ totals: Totals }>("/money");
  const clients = useApi<Client[]>("/clients");
  const hour = new Date().getHours();
  const greet = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  if (!money$.data || !clients.data) return <Loading />;
  const t = money$.data.totals;
  const active = clients.data.filter((c) => c.status === "ACTIVE");

  return (
    <>
      <PageHeader title={greet} description={new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total MRR" value={money(t.mrr)} sub="Monthly recurring" icon={<TrendingUp size={16} />} />
        <StatCard label="Total clients" value={String(t.activeClients)} sub={`${t.totalClients - t.activeClients} churned`} icon={<Users size={16} />} />
        <StatCard label="Revenue this month" value={money(t.revenueThisMonth)} sub="Collected so far" icon={<CircleDollarSign size={16} />} />
        <StatCard label="Outstanding" value={money(t.outstanding)} sub="Due and not yet collected" accent={t.outstanding ? "#FF9F0A" : undefined} icon={<Wallet size={16} />} />
      </div>

      <div className="mb-3 mt-8 flex items-center justify-between">
        <h2 className="text-[20px]">Production</h2>
        <Link to="/clients" className="text-[13px] font-medium text-accent-blue">All clients →</Link>
      </div>
      {active.length === 0 ? (
        <Card><EmptyState icon={<Users size={20} />} title="No active clients" body="Add your first client to see their production stage here." action={<Link to="/clients"><Button variant="primary">Add client</Button></Link>} /></Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {active.map((c) => {
            const s = stageOf(c.currentStage) ?? stageOf("WAITING_FOR_FOOTAGE")!;
            return (
              <Link key={c.id} to={`/clients/${c.id}`} className="glass flex items-center gap-3 rounded-card p-4 transition hover:-translate-y-0.5 hover:bg-glass-hover">
                <Avatar name={c.name} src={c.channelThumbnail} size={40} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[15px] font-medium">{c.name}</div>
                  <Pill color={s.color} className="mt-1">{s.label}</Pill>
                </div>
              </Link>
            );
          })}
        </div>
      )}

      <DailyObjectives />
    </>
  );
}

function DailyObjectives() {
  const { data, reload, setData } = useApi<{ items: Objective[]; guarantee: Guarantee[] }>("/objectives");
  const [text, setText] = useState("");
  if (!data) return null;

  async function add() {
    if (!text.trim()) return;
    await api("/objectives", { body: { text } });
    setText("");
    reload();
  }
  async function toggle(o: Objective) {
    setData((d) => d && { ...d, items: d.items.map((x) => (x.id === o.id ? { ...x, done: o.done ? 0 : 1 } : x)) });
    await api(`/objectives/${o.id}`, { method: "PATCH", body: { done: !o.done } });
  }
  async function remove(o: Objective) {
    setData((d) => d && { ...d, items: d.items.filter((x) => x.id !== o.id) });
    await api(`/objectives/${o.id}`, { method: "DELETE" });
  }
  const flagged = data.guarantee.filter((g) => g.status !== "OK").length;

  return (
    <Card className="mt-8" title="Daily Objectives" action={<span className="text-[13px] text-fg-2">{data.items.filter((o) => !o.done).length} open</span>}>
      <ul className="space-y-1">
        {data.items.map((o) => (
          <li key={o.id} className="group flex items-start gap-3 rounded-md px-2 py-2 hover:bg-glass">
            <button onClick={() => toggle(o)} aria-label={o.done ? "Mark not done" : "Mark done"}
              className={cn("mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border-[1.5px] transition", o.done ? "border-[#30D158] bg-[#30D158] text-white" : "border-fg-2/50 hover:border-accent-blue")}>
              {o.done ? <Check size={12} strokeWidth={3} /> : null}
            </button>
            <span className={cn("flex-1 text-[15px]", !!o.done && "text-fg-2 line-through")}>
              {o.text}
              {o.clientName && <span className="ml-2 text-[12px] text-fg-2">· {o.clientName}</span>}
            </span>
            <button onClick={() => remove(o)} aria-label="Delete objective" className="text-fg-2 opacity-0 transition hover:text-[#FF453A] group-hover:opacity-100"><Trash2 size={14} /></button>
          </li>
        ))}
      </ul>
      <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); add(); }}>
        <Input value={text} onChange={(e) => setText(e.target.value)} placeholder="Add an objective for today…" />
        <Button type="submit" disabled={!text.trim()}><Plus size={15} /> Add</Button>
      </form>

      <div className="mt-6 rounded-md border-[0.5px] border-line bg-glass p-4">
        <div className="mb-3 flex items-center gap-2">
          <ShieldCheck size={16} className="text-accent-blue" />
          <h4 className="text-[15px] font-semibold">30-day guarantee tracker</h4>
          {flagged > 0 && <Pill color="#FF9F0A" className="ml-auto"><AlertTriangle size={11} /> {flagged} need attention</Pill>}
        </div>
        {data.guarantee.length === 0 ? (
          <p className="text-[13px] text-fg-2">No active clients inside their first 30 days.</p>
        ) : (
          <ul className="space-y-3">
            {data.guarantee.map((g) => {
              const c = GUARANTEE_COLORS[g.status];
              return (
                <li key={g.id} className="flex items-center gap-3">
                  <Avatar name={g.name} src={g.channelThumbnail} size={28} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2 text-[13px]">
                      <Link to={`/clients/${g.id}`} className="truncate font-medium hover:underline">{g.name}</Link>
                      <span className="shrink-0 tabular-nums text-fg-2">
                        Day {Math.min(g.day, 30)} of 30
                        {g.status === "PAST" && " · window closed"}
                        {" · "}{g.viewsChange == null ? <Link to={`/analytics?client=${g.id}`} className="text-accent-blue">track views</Link> : <span style={{ color: g.viewsChange > 0 ? "#30D158" : "#FF453A" }}>views {g.viewsChange > 0 ? "+" : ""}{compact(g.viewsChange)}</span>}
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[var(--border)]">
                      <div className="h-full rounded-full" style={{ width: `${Math.min(100, (g.day / 30) * 100)}%`, background: c }} />
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Card>
  );
}
