import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ChevronDown, ExternalLink, Pencil, Plus, RefreshCw, Sparkles, Trash2 } from "lucide-react";
import { Avatar } from "../../components/Avatar";
import { NotConfigured } from "../../components/NotConfigured";
import { Button, Card, Input, Loading, Pill, Select, Textarea } from "../../components/ui";
import { ApiError, api } from "../../lib/api";
import { useApi } from "../../lib/useApi";
import { useIntegrations } from "../../lib/integrations";
import { PAYMENT_COLORS, PLANS, ROLES, compact, date, money, parseJson, relTime } from "../../lib/format";
import { cn } from "../../lib/cn";
import { ClientForm } from "./ClientForm";
import { PipelineTracker } from "./PipelineTracker";
import type { Client, Payment, Progress, TeamMember } from "./types";

interface Detail { client: Client; progress: Progress[]; team: TeamMember[]; payments: Payment[]; analytics: Array<{ date: string; views: number; subscribers: number; watchHours: number | null; impressionsCTR: number | null }> }
interface Video { id: string; title: string; publishedAt: string; durationSec: number; isLongForm: boolean; views: number; thumbnail: string }

export default function ClientDetail({ extra }: { extra?: (c: Client) => React.ReactNode }) {
  const { id } = useParams();
  const nav = useNavigate();
  const loc = useLocation() as { state?: { analyze?: boolean } };
  const { data, loading, reload, setData } = useApi<Detail>(`/clients/${id}`);
  const integrations = useIntegrations();
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisErr, setAnalysisErr] = useState<string | null>(null);
  const [notConfigured, setNotConfigured] = useState(false);
  const [editing, setEditing] = useState(false);
  const started = useRef(false);

  async function analyze() {
    setAnalyzing(true);
    setAnalysisErr(null);
    try {
      const client = await api<Client>(`/clients/${id}/analyze`, { body: {} });
      setData((d) => (d ? { ...d, client } : d));
      reload();
    } catch (e) {
      if (e instanceof ApiError && e.notConfigured) setNotConfigured(true);
      else setAnalysisErr((e as Error).message);
    } finally {
      setAnalyzing(false);
    }
  }

  useEffect(() => {
    if (loc.state?.analyze && !started.current && integrations) {
      started.current = true;
      nav(".", { replace: true, state: {} });
      if (integrations.claude.configured) analyze();
      else setNotConfigured(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [integrations]);

  if (loading && !data) return <Loading />;
  if (!data) return <p className="text-fg-2">Client not found. <Link className="text-accent-blue" to="/clients">Back to clients</Link></p>;

  const { client, progress, team, payments, analytics } = data;
  const claudeMissing = notConfigured || (integrations && !integrations.claude.configured);
  const strategy = parseJson<Array<{ bullet: string; reasoning: string }>>(client.strategyJson, []);
  const stats = parseJson<{ subscribers: number; totalViews: number; videoCount: number } | null>(client.channelStats, null);
  const videos = parseJson<Video[]>(client.recentVideos, []);
  const err = analysisErr ?? client.analysisError;

  async function setStage(stage: string) {
    await api(`/clients/${id}/progress`, { body: { stage } });
    reload();
  }

  return (
    <>
      <Link to="/clients" className="mb-5 inline-flex items-center gap-1 text-[13px] font-medium text-fg-2 hover:text-fg"><ArrowLeft size={14} />Clients</Link>

      <div className="mb-8 flex flex-wrap items-center gap-5">
        <Avatar src={client.channelThumbnail} name={client.name} size={72} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[30px] leading-tight">{client.name}</h1>
            <Pill color={client.status === "ACTIVE" ? "#30D158" : "#86868b"}>{client.status === "ACTIVE" ? "Active" : "Churned"}</Pill>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[14px] text-fg-2">
            <span>{client.planType === "CUSTOM" && client.customPlanLabel ? client.customPlanLabel : PLANS[client.planType]}</span>
            <span>·</span><span className="font-medium text-fg">{money(client.monthlyFee)}/mo</span>
            <span>·</span><span>Started {date(client.startDate)}</span>
            {client.channelUrl && <a href={client.channelUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-accent-blue hover:underline">Channel <ExternalLink size={12} /></a>}
          </div>
        </div>
        <div className="flex gap-2">
          <Button onClick={() => setEditing(true)}><Pencil size={14} />Edit</Button>
          <Button variant="primary" loading={analyzing} onClick={analyze} disabled={!!claudeMissing}><RefreshCw size={14} />Refresh analysis</Button>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <Card title="Overview" action={client.analyzedAt && <span className="text-[12px] text-fg-2">Analyzed {relTime(client.analyzedAt)}</span>}>
            {stats && (
              <div className="mb-4 grid grid-cols-3 gap-3">
                {[["Subscribers", stats.subscribers], ["Total views", stats.totalViews], ["Videos", stats.videoCount]].map(([l, v]) => (
                  <div key={l as string} className="rounded-md bg-glass px-3 py-2.5"><div className="text-[12px] text-fg-2">{l}</div><div className="text-[20px] font-semibold tabular-nums">{compact(v as number)}</div></div>
                ))}
              </div>
            )}
            {analyzing ? <AnalyzingState /> : client.channelSummary ? (
              <div className="space-y-4 text-[15px] leading-relaxed">
                <p>{client.channelSummary}</p>
                {client.contentStyle && <Section title="Content style">{client.contentStyle}</Section>}
                {client.offers && <Section title="What they sell">{client.offers}</Section>}
                {client.growthOpportunities && <Section title="Growth opportunities">{client.growthOpportunities}</Section>}
              </div>
            ) : claudeMissing ? <NotConfigured integration="claude" /> : (
              <div className="text-[14px] text-fg-2">No analysis yet. <button className="font-medium text-accent-blue" onClick={analyze}>Run it now</button></div>
            )}
            {err && !analyzing && <p className="mt-3 text-[13px] text-accent-red">Analysis failed: {err}</p>}
          </Card>

          <Card title="Strategy" action={<span className="text-[12px] text-fg-2">Click a point for the reasoning</span>}>
            {analyzing ? <AnalyzingState /> : strategy.length ? (
              <ul className="space-y-2">{strategy.map((s, i) => <StrategyBullet key={i} {...s} />)}</ul>
            ) : claudeMissing ? <NotConfigured integration="claude" compact /> : <p className="text-[14px] text-fg-2">Strategy appears here after the channel is analyzed.</p>}
          </Card>

          <Card title="Production pipeline" action={<span className="text-[12px] text-fg-2">Click a stage to update</span>}>
            <PipelineTracker current={progress[0]} onSelect={setStage} />
          </Card>

          {extra?.(client)}

          {!!videos.length && (
            <Card title="Latest uploads" action={<span className="text-[12px] text-fg-2">Long-form = 4 min or longer</span>}>
              <ul className="divide-y-[0.5px] divide-line">
                {videos.slice(0, 8).map((v) => (
                  <li key={v.id} className="flex items-center gap-3 py-2.5">
                    <img src={v.thumbnail} alt="" className="h-12 w-20 shrink-0 rounded-[8px] object-cover" />
                    <a href={`https://youtu.be/${v.id}`} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate text-[14px] hover:text-accent-blue">{v.title}</a>
                    <Pill color={v.isLongForm ? "#0A84FF" : "#BF5AF2"}>{v.isLongForm ? "Long" : "Short"} · {Math.floor(v.durationSec / 60)}:{String(v.durationSec % 60).padStart(2, "0")}</Pill>
                    <span className="w-20 text-right text-[13px] text-fg-2 tabular-nums">{compact(v.views)}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>

        <div className="space-y-5">
          <TeamCard clientId={client.id} team={team} onChange={reload} />
          <PaymentsCard payments={payments} onChange={reload} />
          <Card title="Performance">
            {analytics.length ? (
              <div className="grid grid-cols-2 gap-3 text-[13px]">
                {[["Subscribers", compact(analytics[0].subscribers)], ["Views", compact(analytics[0].views)],
                  ["Watch hours", analytics[0].watchHours != null ? compact(analytics[0].watchHours) : "—"],
                  ["CTR", analytics[0].impressionsCTR != null ? `${analytics[0].impressionsCTR}%` : "—"]].map(([l, v]) => (
                  <div key={l} className="rounded-md bg-glass px-3 py-2"><div className="text-fg-2">{l}</div><div className="text-[17px] font-semibold">{v}</div></div>
                ))}
                <p className="col-span-2 text-[12px] text-fg-2">As of {date(analytics[0].date)} · <Link className="text-accent-blue" to={`/analytics?client=${client.id}`}>Open analytics</Link></p>
              </div>
            ) : <p className="text-[14px] text-fg-2">No analytics yet. <Link className="text-accent-blue" to={`/analytics?client=${client.id}`}>Pull or add stats</Link></p>}
          </Card>
          <NotesCard client={client} />
        </div>
      </div>

      <ClientForm open={editing} client={client} onClose={() => setEditing(false)} onSaved={() => reload()} />
    </>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return <div><h4 className="mb-1 text-[13px] font-semibold uppercase tracking-wide text-fg-2">{title}</h4><p className="whitespace-pre-line">{children}</p></div>;
}

function AnalyzingState() {
  return (
    <div className="space-y-2.5 py-1">
      <div className="flex items-center gap-2 text-[14px] text-accent-blue"><Sparkles size={15} className="animate-pulse" />Analyzing the channel's latest uploads… this can take up to a minute.</div>
      {[92, 78, 85, 60].map((w) => <div key={w} className="h-3 animate-pulse rounded-full bg-glass-hover" style={{ width: `${w}%` }} />)}
    </div>
  );
}

function StrategyBullet({ bullet, reasoning }: { bullet: string; reasoning: string }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="rounded-md bg-glass">
      <button onClick={() => setOpen(!open)} className="flex w-full items-start gap-3 px-3.5 py-3 text-left">
        <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-accent-blue" />
        <span className="flex-1 text-[15px] font-medium">{bullet}</span>
        <ChevronDown size={16} className={cn("mt-0.5 shrink-0 text-fg-2 transition-transform", open && "rotate-180")} />
      </button>
      {open && <p className="page-in whitespace-pre-line px-3.5 pb-3.5 pl-8 text-[14px] leading-relaxed text-fg-2">{reasoning}</p>}
    </li>
  );
}

function TeamCard({ clientId, team, onChange }: { clientId: string; team: TeamMember[]; onChange: () => void }) {
  const [adding, setAdding] = useState(false);
  const [f, setF] = useState({ name: "", role: "LONG_FORM_EDITOR", cost: "" });
  const total = team.reduce((s, t) => s + t.cost, 0);
  async function add() {
    if (!f.name.trim()) return;
    await api("/team", { body: { ...f, clientId, cost: Number(f.cost) || 0 } });
    setF({ name: "", role: "LONG_FORM_EDITOR", cost: "" });
    setAdding(false);
    onChange();
  }
  return (
    <Card title="Team" action={<Button size="sm" variant="ghost" onClick={() => setAdding(!adding)}><Plus size={14} />Assign</Button>}>
      {adding && (
        <div className="mb-3 space-y-2 rounded-md bg-glass p-3 page-in">
          <Input placeholder="Name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          <div className="flex gap-2">
            <Select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}>{Object.entries(ROLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
            <Input className="w-28" type="number" placeholder="$/mo" value={f.cost} onChange={(e) => setF({ ...f, cost: e.target.value })} />
          </div>
          <Button size="sm" variant="primary" className="w-full" onClick={add}>Add to team</Button>
        </div>
      )}
      {team.length ? (
        <ul className="space-y-1">
          {team.map((t) => (
            <li key={t.id} className="group flex items-center gap-3 rounded-md px-2 py-1.5 hover:bg-glass">
              <Avatar name={t.name} size={30} />
              <div className="min-w-0 flex-1"><div className="truncate text-[14px] font-medium">{t.name}</div><div className="text-[12px] text-fg-2">{ROLES[t.role]}</div></div>
              <span className="text-[13px] tabular-nums text-fg-2">{money(t.cost)}</span>
              <button aria-label="Remove" className="text-fg-2 opacity-0 transition group-hover:opacity-100 hover:text-accent-red"
                onClick={async () => { await api(`/team/${t.id}`, { method: "DELETE" }); onChange(); }}><Trash2 size={13} /></button>
            </li>
          ))}
          <li className="flex justify-between border-t-[0.5px] border-line px-2 pt-2 text-[13px]"><span className="text-fg-2">Team cost</span><span className="font-semibold">{money(total)}/mo</span></li>
        </ul>
      ) : !adding && <p className="text-[14px] text-fg-2">No one assigned yet.</p>}
    </Card>
  );
}

function PaymentsCard({ payments, onChange }: { payments: Payment[]; onChange: () => void }) {
  const t = new Date().toISOString().slice(0, 10);
  const upcoming = payments.filter((p) => p.status !== "PAID").sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const history = payments.filter((p) => p.status === "PAID");
  async function toggle(p: Payment) {
    await api(`/payments/${p.id}`, { method: "PATCH", body: { paid: p.status !== "PAID" } });
    onChange();
  }
  const Row = ({ p }: { p: Payment }) => (
    <li className="flex items-center gap-2 py-2 text-[13px]">
      <div className="min-w-0 flex-1"><div className="font-medium">{p.type === "SETUP" ? "Setup fee" : "Monthly"} · {money(p.amount)}</div><div className="text-fg-2">{p.status === "PAID" ? `Paid ${date(p.paidDate)}` : `Due ${date(p.dueDate)}`}</div></div>
      <Pill color={PAYMENT_COLORS[p.status]}>{p.status === "PAID" ? "Paid" : p.status === "OVERDUE" ? "Overdue" : "Pending"}</Pill>
      {p.status !== "PAID" && p.dueDate <= t ? <Button size="sm" variant="ghost" onClick={() => toggle(p)}>Mark paid</Button> : null}
    </li>
  );
  return (
    <Card title="Payments">
      {!payments.length ? <p className="text-[14px] text-fg-2">Payments are created from the start date and fees.</p> : (
        <>
          {!!upcoming.length && <><h4 className="text-[12px] font-semibold uppercase tracking-wide text-fg-2">Upcoming & due</h4><ul className="divide-y-[0.5px] divide-line">{upcoming.slice(0, 4).map((p) => <Row key={p.id} p={p} />)}</ul></>}
          {!!history.length && <><h4 className="mt-3 text-[12px] font-semibold uppercase tracking-wide text-fg-2">History</h4><ul className="divide-y-[0.5px] divide-line">{history.slice(0, 6).map((p) => <Row key={p.id} p={p} />)}</ul></>}
        </>
      )}
    </Card>
  );
}

function NotesCard({ client }: { client: Client }) {
  const [notes, setNotes] = useState(client.notes ?? "");
  const [saved, setSaved] = useState(true);
  useEffect(() => setNotes(client.notes ?? ""), [client.notes]);
  return (
    <Card title="Notes" action={<span className="text-[12px] text-fg-2">{saved ? "Saved" : "Saving…"}</span>}>
      <Textarea className="min-h-36" placeholder="Anything worth remembering about this client…" value={notes}
        onChange={(e) => { setNotes(e.target.value); setSaved(false); }}
        onBlur={async () => { await api(`/clients/${client.id}`, { method: "PATCH", body: { notes } }); setSaved(true); }} />
    </Card>
  );
}
