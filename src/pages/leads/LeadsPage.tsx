import { useState } from "react";
import { ChevronRight, ExternalLink, Plus, Target, Trash2 } from "lucide-react";
import { PageHeader } from "../../components/PageHeader";
import { Button, Confirm, Field, Input, Loading, Modal, Select, StatCard, Textarea } from "../../components/ui";
import { api } from "../../lib/api";
import { useApi } from "../../lib/useApi";
import { money } from "../../lib/format";

interface Lead { id: string; name: string; channelUrl: string | null; notes: string | null; status: Status; upfrontCash: number; monthlyRecurring: number; createdAt: string }
type Status = "TO_CONTACT" | "CONTACTED" | "IN_TALKS" | "CLOSED" | "LOST";
const STATUSES: Array<{ id: Status; label: string; color: string }> = [
  { id: "TO_CONTACT", label: "To Contact", color: "#86868b" },
  { id: "CONTACTED", label: "Contacted", color: "#64D2FF" },
  { id: "IN_TALKS", label: "In Talks", color: "#FF9F0A" },
  { id: "CLOSED", label: "Closed", color: "#30D158" },
  { id: "LOST", label: "Lost", color: "#FF453A" },
];
const NEXT: Partial<Record<Status, Status>> = { TO_CONTACT: "CONTACTED", CONTACTED: "IN_TALKS", IN_TALKS: "CLOSED" };
type Draft = Partial<Omit<Lead, "upfrontCash" | "monthlyRecurring">> & { upfrontCash: string; monthlyRecurring: string };

export default function LeadsPage() {
  const { data, reload, setData } = useApi<Lead[]>("/leads");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [del, setDel] = useState<Lead | null>(null);
  const [saving, setSaving] = useState(false);
  if (!data) return <Loading />;

  const sum = (list: Lead[], k: "upfrontCash" | "monthlyRecurring") => list.reduce((a, l) => a + l[k], 0);
  const open = data.filter((l) => !["CLOSED", "LOST"].includes(l.status));
  const closed = data.filter((l) => l.status === "CLOSED");

  async function save() {
    if (!draft) return;
    setSaving(true);
    try {
      await api(draft.id ? `/leads/${draft.id}` : "/leads", { method: draft.id ? "PATCH" : "POST", body: draft });
      setDraft(null);
      reload();
    } finally { setSaving(false); }
  }
  async function move(l: Lead, status: Status) {
    setData((d) => d?.map((x) => (x.id === l.id ? { ...x, status } : x)) ?? null);
    await api(`/leads/${l.id}`, { method: "PATCH", body: { status } });
  }
  const edit = (l?: Lead, status: Status = "TO_CONTACT") => setDraft(l ? { ...l, upfrontCash: String(l.upfrontCash || ""), monthlyRecurring: String(l.monthlyRecurring || "") } : { status, upfrontCash: "", monthlyRecurring: "" });

  return (
    <>
      <PageHeader title="Leads" description="Prospects from first contact to signed — with what each is worth."
        actions={<Button variant="primary" onClick={() => edit()}><Plus size={15} /> Add lead</Button>} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Open pipeline · upfront" value={money(sum(open, "upfrontCash"))} sub={`${open.length} open leads`} />
        <StatCard label="Open pipeline · monthly" value={money(sum(open, "monthlyRecurring"))} sub="Potential MRR" />
        <StatCard label="Closed · upfront" value={money(sum(closed, "upfrontCash"))} sub={`${closed.length} won`} accent={closed.length ? "#30D158" : undefined} />
        <StatCard label="Closed · monthly" value={money(sum(closed, "monthlyRecurring"))} sub="Won MRR" accent={closed.length ? "#30D158" : undefined} />
      </div>

      <div className="-mx-1 mt-5 grid auto-cols-[260px] grid-flow-col gap-4 overflow-x-auto px-1 pb-3 xl:auto-cols-auto xl:grid-flow-row xl:grid-cols-5">
        {STATUSES.map((s) => {
          const list = data.filter((l) => l.status === s.id);
          return (
            <section key={s.id} className="glass flex flex-col rounded-card p-3">
              <div className="mb-1 flex items-center gap-2 px-1">
                <span className="size-2 rounded-full" style={{ background: s.color }} />
                <h3 className="text-[14px] font-semibold">{s.label}</h3>
                <span className="text-[12px] text-fg-2">{list.length}</span>
                <button onClick={() => edit(undefined, s.id)} aria-label={`Add lead to ${s.label}`} className="ml-auto text-fg-2 hover:text-fg"><Plus size={15} /></button>
              </div>
              <div className="mb-3 px-1 text-[12px] tabular-nums text-fg-2">{money(sum(list, "upfrontCash"))} upfront · {money(sum(list, "monthlyRecurring"))}/mo</div>
              <ul className="flex-1 space-y-2">
                {list.map((l) => (
                  <li key={l.id} className="group cursor-pointer rounded-md border-[0.5px] border-line bg-glass p-3 transition hover:bg-glass-hover" onClick={() => edit(l)}>
                    <div className="flex items-start gap-2">
                      <span className="min-w-0 flex-1 text-[14px] font-medium">{l.name}</span>
                      {l.channelUrl && <a href={l.channelUrl} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="text-fg-2 hover:text-fg" aria-label="Open channel"><ExternalLink size={13} /></a>}
                    </div>
                    {l.notes && <p className="mt-1 line-clamp-2 text-[12px] text-fg-2">{l.notes}</p>}
                    <div className="mt-2 flex items-center justify-between text-[12px] tabular-nums">
                      <span className="text-fg-2">{money(l.upfrontCash)} + {money(l.monthlyRecurring)}/mo</span>
                      {NEXT[l.status] && (
                        <button onClick={(e) => { e.stopPropagation(); move(l, NEXT[l.status]!); }} title={`Move to ${STATUSES.find((x) => x.id === NEXT[l.status])!.label}`}
                          className="inline-flex items-center rounded-[6px] px-1 text-fg-2 opacity-0 hover:bg-glass hover:text-fg group-hover:opacity-100"><ChevronRight size={14} /></button>
                      )}
                    </div>
                  </li>
                ))}
                {list.length === 0 && <li className="rounded-md border-[0.5px] border-dashed border-line p-3 text-center text-[12px] text-fg-2">Empty</li>}
              </ul>
            </section>
          );
        })}
      </div>
      {data.length === 0 && <p className="mt-2 flex items-center gap-2 text-[13px] text-fg-2"><Target size={14} /> Add your first prospect to start the pipeline.</p>}

      <Modal open={!!draft} onClose={() => setDraft(null)} title={draft?.id ? "Edit lead" : "New lead"}
        footer={<>
          {draft?.id && <Button variant="danger" className="mr-auto" onClick={() => { setDel(data.find((l) => l.id === draft.id) ?? null); setDraft(null); }}><Trash2 size={14} /> Delete</Button>}
          <Button variant="ghost" onClick={() => setDraft(null)}>Cancel</Button>
          <Button variant="primary" loading={saving} disabled={!draft?.name?.trim()} onClick={save}>Save</Button>
        </>}>
        {draft && (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Name" className="col-span-2"><Input autoFocus value={draft.name ?? ""} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Creator or company" /></Field>
            <Field label="Channel URL" className="col-span-2"><Input value={draft.channelUrl ?? ""} onChange={(e) => setDraft({ ...draft, channelUrl: e.target.value })} placeholder="https://youtube.com/@…" /></Field>
            <Field label="Status" className="col-span-2"><Select value={draft.status} onChange={(e) => setDraft({ ...draft, status: e.target.value as Status })}>{STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</Select></Field>
            <Field label="Upfront cash ($)"><Input inputMode="numeric" value={draft.upfrontCash} onChange={(e) => setDraft({ ...draft, upfrontCash: e.target.value })} placeholder="e.g. 5000" /></Field>
            <Field label="Monthly recurring ($)"><Input inputMode="numeric" value={draft.monthlyRecurring} onChange={(e) => setDraft({ ...draft, monthlyRecurring: e.target.value })} placeholder="e.g. 3000" /></Field>
            <Field label="Notes" className="col-span-2"><Textarea value={draft.notes ?? ""} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} /></Field>
          </div>
        )}
      </Modal>
      <Confirm open={!!del} onClose={() => setDel(null)} title="Delete lead?" message={`${del?.name} will be removed from the pipeline.`}
        onConfirm={async () => { await api(`/leads/${del!.id}`, { method: "DELETE" }); setDel(null); reload(); }} />
    </>
  );
}
