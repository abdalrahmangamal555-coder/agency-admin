import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, Pencil, Plus, Trash2, UsersRound } from "lucide-react";
import { PageHeader } from "../../components/PageHeader";
import { Avatar } from "../../components/Avatar";
import { Button, Card, Confirm, EmptyState, Field, Input, Loading, Modal, Pill, Select, StatCard } from "../../components/ui";
import { api } from "../../lib/api";
import { useApi } from "../../lib/useApi";
import { ROLES, money } from "../../lib/format";
import type { Client, TeamMember } from "../clients/types";

const ROLE_COLORS: Record<string, string> = { CHANNEL_MANAGER: "#0A84FF", SHORT_FORM_EDITOR: "#64D2FF", LONG_FORM_EDITOR: "#5E5CE6", THUMBNAIL_DESIGNER: "#BF5AF2" };
type Draft = { id?: string; name: string; role: string; cost: string; clientId: string };

export default function TeamPage() {
  const team = useApi<TeamMember[]>("/team");
  const clients = useApi<Client[]>("/clients");
  const settings = useApi<{ values: Record<string, string> }>("/settings");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [del, setDel] = useState<TeamMember | null>(null);
  const [saving, setSaving] = useState(false);
  const limit = Number(settings.data?.values.capacity_limit ?? 4) || 4;

  const capacity = useMemo(() => {
    const m = new Map<string, { name: string; roles: Set<string>; clients: Set<string>; cost: number }>();
    for (const t of team.data ?? []) {
      const k = t.name.trim().toLowerCase();
      const e = m.get(k) ?? { name: t.name.trim(), roles: new Set(), clients: new Set(), cost: 0 };
      e.roles.add(t.role);
      if (t.clientId) e.clients.add(t.clientId);
      e.cost += t.cost;
      m.set(k, e);
    }
    return [...m.values()].sort((a, b) => b.clients.size - a.clients.size);
  }, [team.data]);

  if (!team.data || !clients.data) return <Loading />;
  const lanes = [
    ...clients.data.filter((c) => c.status === "ACTIVE").map((c) => ({ id: c.id, name: c.name, thumb: c.channelThumbnail, fee: c.monthlyFee })),
    ...(team.data.some((t) => !t.clientId) ? [{ id: "", name: "Unassigned", thumb: null, fee: 0 }] : []),
  ];
  const total = team.data.reduce((a, t) => a + t.cost, 0);
  const overloaded = capacity.filter((p) => p.clients.size > limit);

  async function save() {
    if (!draft) return;
    setSaving(true);
    const body = { name: draft.name, role: draft.role, cost: Number(draft.cost) || 0, clientId: draft.clientId || null };
    try { await api(draft.id ? `/team/${draft.id}` : "/team", { method: draft.id ? "PATCH" : "POST", body }); setDraft(null); team.reload(); }
    finally { setSaving(false); }
  }
  async function setLimit(v: string) {
    await api("/settings", { method: "PUT", body: { capacity_limit: v } });
    settings.reload();
  }

  return (
    <>
      <PageHeader title="Team" description="Who works on which client, what it costs, and who has too much on their plate."
        actions={<Button variant="primary" onClick={() => setDraft({ name: "", role: "SHORT_FORM_EDITOR", cost: "", clientId: lanes[0]?.id ?? "" })}><Plus size={15} /> Add member</Button>} />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Monthly team cost" value={money(total)} sub={`${team.data.length} assignments`} />
        <StatCard label="People" value={String(capacity.length)} sub="Unique team members" />
        <StatCard label="Overloaded" value={String(overloaded.length)} sub={`More than ${limit} clients`} accent={overloaded.length ? "#FF9F0A" : undefined} />
      </div>

      {lanes.length === 0 ? (
        <Card className="mt-5"><EmptyState icon={<UsersRound size={20} />} title="No active clients" body="Team lanes appear per client." action={<Link to="/clients"><Button>Go to Clients</Button></Link>} /></Card>
      ) : (
        <div className="-mx-1 mt-5 flex gap-4 overflow-x-auto px-1 pb-3">
          {lanes.map((l) => {
            const members = team.data!.filter((t) => (t.clientId ?? "") === l.id);
            const cost = members.reduce((a, t) => a + t.cost, 0);
            return (
              <section key={l.id || "none"} className="glass flex w-[290px] shrink-0 flex-col rounded-card p-4">
                <div className="mb-3 flex items-center gap-2.5">
                  {l.id ? <Avatar name={l.name} src={l.thumb} size={32} /> : <div className="glass grid size-8 place-items-center rounded-full"><UsersRound size={15} /></div>}
                  <div className="min-w-0 flex-1">
                    {l.id ? <Link to={`/clients/${l.id}`} className="block truncate text-[15px] font-semibold hover:underline">{l.name}</Link> : <span className="text-[15px] font-semibold">{l.name}</span>}
                    <div className="text-[12px] text-fg-2">Team cost <span className="font-medium text-fg tabular-nums">{money(cost)}</span>{l.fee ? ` · fee ${money(l.fee)}` : ""}</div>
                  </div>
                </div>
                <ul className="flex-1 space-y-2">
                  {members.map((m) => {
                    const over = (capacity.find((p) => p.name.toLowerCase() === m.name.trim().toLowerCase())?.clients.size ?? 0) > limit;
                    return (
                      <li key={m.id} className="group rounded-md border-[0.5px] border-line bg-glass p-3">
                        <div className="flex items-center gap-2">
                          <span className="min-w-0 flex-1 truncate text-[14px] font-medium">{m.name}</span>
                          {over && <span title="Overloaded"><AlertTriangle size={13} className="text-[#FF9F0A]" /></span>}
                          <button aria-label="Edit" className="text-fg-2 opacity-0 hover:text-fg group-hover:opacity-100" onClick={() => setDraft({ id: m.id, name: m.name, role: m.role, cost: String(m.cost), clientId: m.clientId ?? "" })}><Pencil size={13} /></button>
                          <button aria-label="Remove" className="text-fg-2 opacity-0 hover:text-[#FF453A] group-hover:opacity-100" onClick={() => setDel(m)}><Trash2 size={13} /></button>
                        </div>
                        <div className="mt-1.5 flex items-center justify-between">
                          <Pill color={ROLE_COLORS[m.role] ?? "#86868b"}>{ROLES[m.role]}</Pill>
                          <span className="text-[13px] tabular-nums text-fg-2">{money(m.cost)}/mo</span>
                        </div>
                      </li>
                    );
                  })}
                  {members.length === 0 && <li className="rounded-md border-[0.5px] border-dashed border-line p-3 text-center text-[13px] text-fg-2">No one assigned yet</li>}
                </ul>
                {l.id && <Button size="sm" variant="ghost" className="mt-3" onClick={() => setDraft({ name: "", role: "SHORT_FORM_EDITOR", cost: "", clientId: l.id })}><Plus size={14} /> Add to {l.name}</Button>}
              </section>
            );
          })}
        </div>
      )}

      <Card className="mt-5" title="Capacity" action={
        <label className="flex items-center gap-2 text-[13px] text-fg-2">Max clients per person
          <Select className="w-20" value={String(limit)} onChange={(e) => setLimit(e.target.value)}>{[1, 2, 3, 4, 5, 6, 8, 10, 12].map((n) => <option key={n}>{n}</option>)}</Select>
        </label>}>
        {capacity.length === 0 ? <p className="text-[14px] text-fg-2">Add team members to see their workload.</p> : (
          <ul className="space-y-3">
            {capacity.map((p) => {
              const n = p.clients.size, over = n > limit, full = n === limit;
              const color = over ? "#FF453A" : full ? "#FF9F0A" : "#30D158";
              return (
                <li key={p.name} className="flex items-center gap-3">
                  <Avatar name={p.name} size={28} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2 text-[13px]">
                      <span className="truncate"><span className="font-medium">{p.name}</span> <span className="text-fg-2">· {[...p.roles].map((r) => ROLES[r]).join(", ")}</span></span>
                      <span className="shrink-0 tabular-nums" style={{ color: over ? color : undefined }}>{n} / {limit} clients{over && " · overloaded"} <span className="text-fg-2">· {money(p.cost)}/mo</span></span>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[var(--border)]">
                      <div className="h-full rounded-full transition-all" style={{ width: `${Math.min(100, (n / limit) * 100)}%`, background: color }} />
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Modal open={!!draft} onClose={() => setDraft(null)} title={draft?.id ? "Edit team member" : "Add team member"}
        footer={<><Button variant="ghost" onClick={() => setDraft(null)}>Cancel</Button><Button variant="primary" loading={saving} disabled={!draft?.name.trim()} onClick={save}>Save</Button></>}>
        {draft && (
          <div className="grid gap-3">
            <Field label="Name" hint="Use the same name across clients so capacity is counted correctly."><Input autoFocus value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} list="team-names" /></Field>
            <datalist id="team-names">{capacity.map((p) => <option key={p.name} value={p.name} />)}</datalist>
            <Field label="Role"><Select value={draft.role} onChange={(e) => setDraft({ ...draft, role: e.target.value })}>{Object.entries(ROLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
            <Field label="Monthly cost for this client ($)"><Input inputMode="numeric" value={draft.cost} onChange={(e) => setDraft({ ...draft, cost: e.target.value })} placeholder="e.g. 800" /></Field>
            <Field label="Client"><Select value={draft.clientId} onChange={(e) => setDraft({ ...draft, clientId: e.target.value })}>
              <option value="">Unassigned</option>
              {clients.data!.filter((c) => c.status === "ACTIVE").map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select></Field>
          </div>
        )}
      </Modal>
      <Confirm open={!!del} onClose={() => setDel(null)} title="Remove team member?" message={`${del?.name} will be removed from this client.`} confirmLabel="Remove"
        onConfirm={async () => { await api(`/team/${del!.id}`, { method: "DELETE" }); setDel(null); team.reload(); }} />
    </>
  );
}
