import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BarChart3, Download, Eye, Link2, MousePointerClick, Pencil, Timer, Trash2, Users } from "lucide-react";
import { PageHeader } from "../../components/PageHeader";
import { Avatar } from "../../components/Avatar";
import { Button, Card, EmptyState, Field, Input, Loading, Modal, Select, StatCard } from "../../components/ui";
import { ChartCard, GlassTooltip, Legend, SERIES, axisProps, gridProps } from "../../components/charts";
import { NotConfigured } from "../../components/NotConfigured";
import { ApiError, api } from "../../lib/api";
import { useApi } from "../../lib/useApi";
import { compact, date, parseJson, relTime } from "../../lib/format";

interface Snap { id: string; clientId: string; date: string; views: number | null; subscribers: number | null; watchHours: number | null; impressionsCTR: number | null; topVideos: string | null; createdAt: string }
interface ClientRow { id: string; name: string; channelThumbnail: string | null; channelUrl: string | null; youtubeChannelId: string | null; status: string; latest: Snap | null; snapshots: number; viewsGrowth: number | null; subsGrowth: number | null; avgCTR: number | null }
interface Overview { clients: ClientRow[]; series: Array<{ clientId: string; date: string; views: number | null; subscribers: number | null; watchHours: number | null }>; youtubeConfigured: boolean }
interface Detail { client: { id: string; name: string; channelThumbnail: string | null; channelUrl: string | null; youtubeChannelId: string | null }; snapshots: Snap[]; youtubeConfigured: boolean }
interface TopVideo { id: string; title: string; views: number; likes: number; comments: number; publishedAt: string; thumbnail: string; isLongForm: boolean }

const n = (v: number | null | undefined) => (v == null ? "—" : compact(v));
const pct = (v: number | null | undefined) => (v == null ? "—" : `${v.toFixed(1)}%`);
const signed = (v: number | null) => (v == null ? "—" : `${v >= 0 ? "+" : ""}${compact(v)}`);
const dayLabel = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });

export default function AnalyticsPage() {
  const [params, setParams] = useSearchParams();
  const clientId = params.get("client");
  const overview = useApi<Overview>("/analytics");
  if (!overview.data) return <Loading />;
  const { clients, youtubeConfigured } = overview.data;

  return (
    <>
      <PageHeader title="Analytics" description="Channel growth for every client: pulled from YouTube or entered by hand."
        actions={
          <Select className="w-56" value={clientId ?? ""} onChange={(e) => setParams(e.target.value ? { client: e.target.value } : {})} aria-label="Choose client">
            <option value="">All clients</option>
            {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        } />
      {!youtubeConfigured && (
        <div className="mb-5">
          <NotConfigured integration="youtube" compact />
          <p className="mt-2 text-[12px] text-fg-2">You can still add stats manually for any client below.</p>
        </div>
      )}
      {clients.length === 0
        ? <EmptyState icon={<BarChart3 size={20} />} title="No clients yet" body="Add a client first, then connect their channel here." action={<Link to="/clients"><Button variant="primary">Go to Clients</Button></Link>} />
        : clientId
          ? <ClientAnalytics key={clientId} clientId={clientId} onChange={overview.reload} />
          : <AllClients data={overview.data} onPick={(id) => setParams({ client: id })} />}
    </>
  );
}

/* ───────────────────────── All clients comparison ───────────────────────── */

function AllClients({ data, onPick }: { data: Overview; onPick: (id: string) => void }) {
  const tracked = data.clients.filter((c) => c.latest);
  const totalSubs = tracked.reduce((a, c) => a + (c.latest?.subscribers ?? 0), 0);
  const totalViews = tracked.reduce((a, c) => a + (c.latest?.views ?? 0), 0);
  const ctrs = tracked.map((c) => c.avgCTR).filter((v): v is number => v != null);
  const watch = tracked.reduce((a, c) => a + (c.latest?.watchHours ?? 0), 0);

  // Up to 8 series (palette limit), largest channels first.
  const top = [...tracked].sort((a, b) => (b.latest?.views ?? 0) - (a.latest?.views ?? 0)).slice(0, 8);
  const viewsSeries = useMemo(() => {
    const dates = [...new Set(data.series.map((s) => s.date))].sort();
    return dates.map((d) => {
      const row: Record<string, string | number | null> = { date: d };
      for (const c of top) row[c.id] = data.series.find((s) => s.clientId === c.id && s.date === d)?.views ?? null;
      return row;
    });
  }, [data.series, top]);
  const subsBars = [...tracked].sort((a, b) => (b.latest?.subscribers ?? 0) - (a.latest?.subscribers ?? 0)).map((c) => ({ name: c.name, subscribers: c.latest?.subscribers ?? 0 }));

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total subscribers" value={n(totalSubs)} sub={`${tracked.length} of ${data.clients.length} clients tracked`} icon={<Users size={16} />} />
        <StatCard label="Total views" value={n(totalViews)} sub="Across all channels" icon={<Eye size={16} />} />
        <StatCard label="Average CTR" value={ctrs.length ? pct(ctrs.reduce((a, b) => a + b, 0) / ctrs.length) : "—"} sub="Impressions click-through" icon={<MousePointerClick size={16} />} />
        <StatCard label="Watch hours" value={watch ? n(watch) : "—"} sub="Latest entries" icon={<Timer size={16} />} />
      </div>

      {tracked.length > 0 && (
        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          <ChartCard title="Total views over time" subtitle={tracked.length > 8 ? "8 largest channels" : "Per client"} rows={viewsSeries}
            legend={<Legend items={top.map((c, i) => ({ label: c.name, color: SERIES(i + 1) }))} />}
            columns={[{ key: "date", label: "Date", format: (v) => dayLabel(String(v)) }, ...top.map((c) => ({ key: c.id, label: c.name, format: (v: unknown) => n(v as number | null) }))]}>
            <ResponsiveContainer>
              <LineChart data={viewsSeries} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid {...gridProps} />
                <XAxis dataKey="date" tickFormatter={dayLabel} {...axisProps} />
                <YAxis tickFormatter={(v) => compact(v)} width={48} {...axisProps} />
                <Tooltip content={<GlassTooltip format={(v) => compact(v)} labelFormat={dayLabel} />} />
                {top.map((c, i) => <Line key={c.id} dataKey={c.id} name={c.name} stroke={SERIES(i + 1)} strokeWidth={2} dot={false} connectNulls />)}
              </LineChart>
            </ResponsiveContainer>
          </ChartCard>
          <ChartCard title="Subscribers by client" subtitle="Latest snapshot" rows={subsBars}
            columns={[{ key: "name", label: "Client" }, { key: "subscribers", label: "Subscribers", format: (v) => n(Number(v)) }]}>
            <ResponsiveContainer>
              <BarChart data={subsBars} layout="vertical" margin={{ top: 0, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid {...gridProps} horizontal={false} vertical />
                <XAxis type="number" tickFormatter={(v) => compact(v)} {...axisProps} />
                <YAxis type="category" dataKey="name" width={110} {...axisProps} />
                <Tooltip cursor={{ fill: "var(--glass)" }} content={<GlassTooltip format={(v) => compact(v)} />} />
                <Bar dataKey="subscribers" name="Subscribers" fill={SERIES(1)} radius={[0, 4, 4, 0]} maxBarSize={22} />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>
      )}

      <Card title="Client comparison" className="mt-5">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-[13px]">
            <thead><tr className="text-left text-fg-2">
              {["Client", "Subscribers", "Subs (30d)", "Total views", "Views (30d)", "Avg CTR", "Watch hours", "Updated"].map((h) => <th key={h} className="pb-2 font-medium">{h}</th>)}
            </tr></thead>
            <tbody>
              {data.clients.map((c) => (
                <tr key={c.id} onClick={() => onPick(c.id)} className="cursor-pointer border-t-[0.5px] border-line hover:bg-glass">
                  <td className="py-2.5"><span className="flex items-center gap-2.5"><Avatar name={c.name} src={c.channelThumbnail} size={26} /><span className="font-medium">{c.name}</span></span></td>
                  <td className="tabular-nums">{n(c.latest?.subscribers)}</td>
                  <td className="tabular-nums text-fg-2">{signed(c.subsGrowth)}</td>
                  <td className="tabular-nums">{n(c.latest?.views)}</td>
                  <td className="tabular-nums text-fg-2">{signed(c.viewsGrowth)}</td>
                  <td className="tabular-nums">{pct(c.avgCTR)}</td>
                  <td className="tabular-nums">{n(c.latest?.watchHours)}</td>
                  <td className="text-fg-2">{c.latest ? date(c.latest.date) : <span className="text-accent-blue">Add stats →</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}

/* ───────────────────────── Per-client dashboard ───────────────────────── */

function ClientAnalytics({ clientId, onChange }: { clientId: string; onChange: () => void }) {
  const { data, reload, error } = useApi<Detail>(`/analytics/${clientId}`);
  const [pulling, setPulling] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [manual, setManual] = useState(false);
  const refresh = () => { reload(); onChange(); };

  if (error) return <EmptyState title="Client not found" body={error.message} />;
  if (!data) return <Loading />;
  const { client, snapshots, youtubeConfigured } = data;
  const latest = snapshots.at(-1) ?? null;
  const ctrs = snapshots.map((s) => s.impressionsCTR).filter((v): v is number => v != null);
  const topVideos = parseJson<TopVideo[]>([...snapshots].reverse().find((s) => s.topVideos)?.topVideos ?? null, []);
  const connected = client.youtubeChannelId || client.channelUrl;

  async function pull() {
    setPulling(true);
    setMsg(null);
    try { await api(`/analytics/${clientId}/pull`, { body: {} }); refresh(); setMsg("Pulled latest stats from YouTube."); }
    catch (e) { setMsg(e instanceof ApiError && e.notConfigured ? "Connect your YouTube API key first." : (e as Error).message); }
    finally { setPulling(false); }
  }

  const chartRows = snapshots.map((s) => ({ date: s.date, views: s.views, subscribers: s.subscribers, watchHours: s.watchHours, ctr: s.impressionsCTR }));
  const dateCol = { key: "date" as const, label: "Date", format: (v: unknown) => dayLabel(String(v)) };

  return (
    <>
      <ChannelConnect client={client} youtubeConfigured={youtubeConfigured} onSaved={refresh} />

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <Button variant="primary" onClick={pull} loading={pulling} disabled={!youtubeConfigured || !connected}
          title={!youtubeConfigured ? "Connect your YouTube API key first" : !connected ? "Connect a channel first" : undefined}>
          <Download size={15} /> Pull from YouTube
        </Button>
        <Button onClick={() => setManual(true)}><Pencil size={14} /> Add stats manually</Button>
        {msg && <span className="text-[13px] text-fg-2">{msg}</span>}
        {latest && <span className="ml-auto text-[12px] text-fg-2">Last snapshot {relTime(latest.createdAt)}</span>}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Subscribers" value={n(latest?.subscribers)} icon={<Users size={16} />} />
        <StatCard label="Total views" value={n(latest?.views)} icon={<Eye size={16} />} />
        <StatCard label="Average CTR" value={ctrs.length ? pct(ctrs.reduce((a, b) => a + b, 0) / ctrs.length) : "—"} sub={ctrs.length ? `${ctrs.length} entries` : "Add from YouTube Studio"} icon={<MousePointerClick size={16} />} />
        <StatCard label="Watch hours" value={n(latest?.watchHours)} sub={latest?.watchHours == null ? "Add from YouTube Studio" : undefined} icon={<Timer size={16} />} />
      </div>

      {snapshots.length === 0 ? (
        <EmptyState icon={<BarChart3 size={20} />} title="No stats yet" body={youtubeConfigured ? "Pull from YouTube or add numbers manually." : "Add numbers manually, or connect a YouTube API key to pull them."} />
      ) : (
        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          <ChartCard title="Views over time" subtitle="Total channel views" rows={chartRows} columns={[dateCol, { key: "views", label: "Views", format: (v) => n(v as number | null) }]}>
            <ResponsiveContainer>
              <AreaChart data={chartRows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <defs><linearGradient id="viewsFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={SERIES(1)} stopOpacity={0.28} /><stop offset="100%" stopColor={SERIES(1)} stopOpacity={0} /></linearGradient></defs>
                <CartesianGrid {...gridProps} />
                <XAxis dataKey="date" tickFormatter={dayLabel} {...axisProps} />
                <YAxis tickFormatter={(v) => compact(v)} width={48} domain={["auto", "auto"]} {...axisProps} />
                <Tooltip content={<GlassTooltip format={(v) => compact(v)} labelFormat={dayLabel} />} />
                <Area dataKey="views" name="Views" stroke={SERIES(1)} strokeWidth={2} fill="url(#viewsFill)" connectNulls />
              </AreaChart>
            </ResponsiveContainer>
          </ChartCard>
          <ChartCard title="Subscribers" subtitle="Growth over time" rows={chartRows} columns={[dateCol, { key: "subscribers", label: "Subscribers", format: (v) => n(v as number | null) }]}>
            <ResponsiveContainer>
              <LineChart data={chartRows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid {...gridProps} />
                <XAxis dataKey="date" tickFormatter={dayLabel} {...axisProps} />
                <YAxis tickFormatter={(v) => compact(v)} width={48} domain={["auto", "auto"]} {...axisProps} />
                <Tooltip content={<GlassTooltip format={(v) => compact(v)} labelFormat={dayLabel} />} />
                <Line dataKey="subscribers" name="Subscribers" stroke={SERIES(1)} strokeWidth={2} dot={chartRows.length < 20} connectNulls />
              </LineChart>
            </ResponsiveContainer>
          </ChartCard>
          <ChartCard title="Watch time trend" subtitle="Watch hours per snapshot" rows={chartRows} columns={[dateCol, { key: "watchHours", label: "Watch hours", format: (v) => n(v as number | null) }]}>
            <ResponsiveContainer>
              <BarChart data={chartRows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid {...gridProps} />
                <XAxis dataKey="date" tickFormatter={dayLabel} {...axisProps} />
                <YAxis tickFormatter={(v) => compact(v)} width={48} {...axisProps} />
                <Tooltip cursor={{ fill: "var(--glass)" }} content={<GlassTooltip format={(v) => compact(v)} labelFormat={dayLabel} />} />
                <Bar dataKey="watchHours" name="Watch hours" fill={SERIES(1)} radius={[4, 4, 0, 0]} maxBarSize={28} />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>
          <ChartCard title="Click-through rate" subtitle="Impressions CTR" rows={chartRows} columns={[dateCol, { key: "ctr", label: "CTR", format: (v) => pct(v as number | null) }]}>
            <ResponsiveContainer>
              <LineChart data={chartRows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid {...gridProps} />
                <XAxis dataKey="date" tickFormatter={dayLabel} {...axisProps} />
                <YAxis tickFormatter={(v) => `${v}%`} width={40} {...axisProps} />
                <Tooltip content={<GlassTooltip format={(v) => `${v.toFixed(1)}%`} labelFormat={dayLabel} />} />
                <Line dataKey="ctr" name="CTR" stroke={SERIES(1)} strokeWidth={2} dot connectNulls />
              </LineChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>
      )}

      <div className="mt-5 grid gap-5 lg:grid-cols-[3fr_2fr]">
        <Card title="Top videos" action={<span className="text-[12px] text-fg-2">From the last 50 uploads</span>}>
          {topVideos.length ? (
            <ul className="space-y-2">
              {topVideos.map((v, i) => (
                <li key={v.id}>
                  <a href={`https://www.youtube.com/watch?v=${v.id}`} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-md p-1.5 hover:bg-glass">
                    <span className="w-4 text-right text-[12px] text-fg-2 tabular-nums">{i + 1}</span>
                    {v.thumbnail && <img src={v.thumbnail} alt="" className="h-11 w-20 shrink-0 rounded-[8px] object-cover" />}
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-1 text-[14px]">{v.title}</span>
                      <span className="text-[12px] text-fg-2">{v.isLongForm ? "Long-form" : "Short"} · {date(v.publishedAt)}</span>
                    </span>
                    <span className="text-[13px] font-medium tabular-nums">{compact(v.views)}</span>
                  </a>
                </li>
              ))}
            </ul>
          ) : <p className="text-[14px] text-fg-2">{youtubeConfigured ? "Pull from YouTube to see the best-performing recent videos." : "Top videos appear after a YouTube pull (needs the API key)."}</p>}
        </Card>
        <Card title="Snapshot history">
          {snapshots.length ? (
            <div className="max-h-[420px] overflow-auto">
              <table className="w-full text-[13px]">
                <thead><tr className="text-left text-fg-2">{["Date", "Subs", "Views", "CTR", "Hours", ""].map((h) => <th key={h} className="pb-2 font-medium">{h}</th>)}</tr></thead>
                <tbody>
                  {[...snapshots].reverse().map((s) => (
                    <tr key={s.id} className="group border-t-[0.5px] border-line">
                      <td className="py-1.5">{dayLabel(s.date)}</td>
                      <td className="tabular-nums">{n(s.subscribers)}</td>
                      <td className="tabular-nums">{n(s.views)}</td>
                      <td className="tabular-nums">{pct(s.impressionsCTR)}</td>
                      <td className="tabular-nums">{n(s.watchHours)}</td>
                      <td className="text-right">
                        <button aria-label="Delete snapshot" className="text-fg-2 opacity-0 hover:text-[#FF453A] group-hover:opacity-100"
                          onClick={async () => { await api(`/analytics/snapshot/${s.id}`, { method: "DELETE" }); refresh(); }}><Trash2 size={13} /></button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="text-[14px] text-fg-2">Nothing recorded yet.</p>}
        </Card>
      </div>

      <ManualEntry open={manual} onClose={() => setManual(false)} clientId={clientId} latest={latest} onSaved={refresh} />
    </>
  );
}

function ChannelConnect({ client, youtubeConfigured, onSaved }: { client: Detail["client"]; youtubeConfigured: boolean; onSaved: () => void }) {
  const current = client.youtubeChannelId ?? client.channelUrl ?? "";
  const [input, setInput] = useState(current);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function save() {
    setSaving(true);
    setErr(null);
    try { await api(`/analytics/${client.id}/channel`, { method: "PUT", body: { input } }); onSaved(); }
    catch (e) { setErr((e as Error).message); }
    finally { setSaving(false); }
  }
  return (
    <section className="glass mb-5 rounded-card p-5">
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex items-center gap-3">
          <Avatar name={client.name} src={client.channelThumbnail} size={40} />
          <div>
            <Link to={`/clients/${client.id}`} className="text-[17px] font-semibold hover:underline">{client.name}</Link>
            <p className="text-[12px] text-fg-2">{client.youtubeChannelId ? `Channel ID ${client.youtubeChannelId}` : client.channelUrl ? "Channel URL saved" : "No channel connected"}</p>
          </div>
        </div>
        <Field label="YouTube channel URL or channel ID" className="min-w-[260px] flex-1"
          hint={youtubeConfigured ? "Resolved and verified with the YouTube API." : "Saved as-is; verified once a YouTube key is connected."}>
          <Input value={input} onChange={(e) => setInput(e.target.value)} placeholder="https://youtube.com/@channel or UC…" onKeyDown={(e) => e.key === "Enter" && save()} />
        </Field>
        <Button onClick={save} loading={saving} disabled={!input.trim() || input.trim() === current}><Link2 size={14} /> {current ? "Update" : "Connect"}</Button>
      </div>
      {err && <p className="mt-2 text-[13px] text-[#FF453A]">{err}</p>}
    </section>
  );
}

function ManualEntry({ open, onClose, clientId, latest, onSaved }: { open: boolean; onClose: () => void; clientId: string; latest: Snap | null; onSaved: () => void }) {
  const blank = () => ({ date: new Date().toISOString().slice(0, 10), subscribers: "", views: "", watchHours: "", impressionsCTR: "" });
  const [f, setF] = useState(blank);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const set = (k: keyof ReturnType<typeof blank>) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  async function save() {
    setSaving(true);
    setErr(null);
    try { await api(`/analytics/${clientId}/manual`, { body: f }); setF(blank()); onClose(); onSaved(); }
    catch (e) { setErr((e as Error).message); }
    finally { setSaving(false); }
  }
  return (
    <Modal open={open} onClose={onClose} title="Add stats manually"
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" onClick={save} loading={saving}>Save snapshot</Button></>}>
      <p className="mb-4 text-[13px] text-fg-2">Copy numbers from YouTube Studio. Leave blank what you don't have. Entries on the same date merge into one snapshot.</p>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Date" className="col-span-2"><Input type="date" value={f.date} onChange={set("date")} /></Field>
        <Field label="Subscribers"><Input inputMode="numeric" value={f.subscribers} onChange={set("subscribers")} placeholder={latest?.subscribers != null ? String(latest.subscribers) : "e.g. 12500"} /></Field>
        <Field label="Total views"><Input inputMode="numeric" value={f.views} onChange={set("views")} placeholder={latest?.views != null ? String(latest.views) : "e.g. 850000"} /></Field>
        <Field label="Watch hours"><Input inputMode="decimal" value={f.watchHours} onChange={set("watchHours")} placeholder="e.g. 4200" /></Field>
        <Field label="Impressions CTR (%)"><Input inputMode="decimal" value={f.impressionsCTR} onChange={set("impressionsCTR")} placeholder="e.g. 6.2" /></Field>
      </div>
      {err && <p className="mt-3 text-[13px] text-[#FF453A]">{err}</p>}
    </Modal>
  );
}
