import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Pencil, Plus, Search, Trash2, Users } from "lucide-react";
import { PageHeader } from "../../components/PageHeader";
import { Avatar } from "../../components/Avatar";
import { Button, Confirm, EmptyState, Input, Loading, Pill, Segmented, Select } from "../../components/ui";
import { api } from "../../lib/api";
import { useApi } from "../../lib/useApi";
import { PLANS, money, stageOf } from "../../lib/format";
import { ClientForm } from "./ClientForm";
import type { Client } from "./types";

export default function ClientsList() {
  const { data, loading, reload } = useApi<Client[]>("/clients");
  const nav = useNavigate();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<"ACTIVE" | "CHURNED" | "ALL">("ACTIVE");
  const [plan, setPlan] = useState("");
  const [editMode, setEditMode] = useState(false);
  const [form, setForm] = useState<{ open: boolean; client: Client | null }>({ open: false, client: null });
  const [toDelete, setToDelete] = useState<Client | null>(null);
  const [deleting, setDeleting] = useState(false);

  const rows = useMemo(() => (data ?? []).filter((c) =>
    (status === "ALL" || c.status === status) &&
    (!plan || c.planType === plan) &&
    (!q || `${c.name} ${c.channelUrl ?? ""}`.toLowerCase().includes(q.toLowerCase())),
  ), [data, q, status, plan]);

  const mrr = (data ?? []).filter((c) => c.status === "ACTIVE").reduce((s, c) => s + c.monthlyFee, 0);

  async function remove() {
    if (!toDelete) return;
    setDeleting(true);
    await api(`/clients/${toDelete.id}`, { method: "DELETE" });
    setDeleting(false);
    setToDelete(null);
    reload();
  }

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <PageHeader title="Clients" description={`${(data ?? []).filter((c) => c.status === "ACTIVE").length} active · ${money(mrr)} MRR`} />
        <div className="flex gap-2">
          {!!data?.length && <Button variant={editMode ? "primary" : "secondary"} onClick={() => setEditMode(!editMode)}><Pencil size={14} />{editMode ? "Done" : "Edit"}</Button>}
          <Button variant="primary" onClick={() => setForm({ open: true, client: null })}><Plus size={15} />Add client</Button>
        </div>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="relative min-w-60 flex-1">
          <Search size={15} className="absolute top-1/2 left-3 -translate-y-1/2 text-fg-2" />
          <Input className="pl-9" placeholder="Search clients…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <Select className="w-48" value={plan} onChange={(e) => setPlan(e.target.value)}>
          <option value="">All plans</option>
          {Object.entries(PLANS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
        <Segmented value={status} onChange={setStatus} options={[{ value: "ACTIVE", label: "Active" }, { value: "CHURNED", label: "Churned" }, { value: "ALL", label: "All" }]} />
      </div>

      <div className="glass overflow-hidden rounded-card">
        {loading && !data ? <Loading /> : !rows.length ? (
          <EmptyState icon={<Users size={20} />} title={data?.length ? "No clients match" : "No clients yet"}
            body={data?.length ? "Try a different search or filter." : "Add your first client by pasting their YouTube channel URL."}
            action={!data?.length && <Button variant="primary" onClick={() => setForm({ open: true, client: null })}><Plus size={15} />Add client</Button>} />
        ) : (
          <ul>
            {rows.map((c, i) => {
              const stage = stageOf(c.currentStage);
              return (
                <li key={c.id} className={i ? "border-t-[0.5px] border-line" : ""}>
                  <div className="flex items-center gap-4 px-5 py-3.5 transition-colors hover:bg-glass">
                    <Link to={`/clients/${c.id}`} className="flex min-w-0 flex-1 items-center gap-4">
                      <Avatar src={c.channelThumbnail} name={c.name} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-[15px] font-medium">{c.name}</span>
                          {c.status === "CHURNED" && <Pill color="#86868b">Churned</Pill>}
                        </div>
                        <div className="truncate text-[13px] text-fg-2">{c.planType === "CUSTOM" && c.customPlanLabel ? c.customPlanLabel : PLANS[c.planType]}</div>
                      </div>
                      <div className="hidden w-44 md:block">{stage ? <Pill color={stage.color}>{stage.label}</Pill> : <span className="text-[13px] text-fg-2">—</span>}</div>
                      <div className="w-28 text-right">
                        <div className="text-[15px] font-semibold tabular-nums">{money(c.monthlyFee)}</div>
                        <div className="text-[12px] text-fg-2">/ month</div>
                      </div>
                    </Link>
                    {editMode && (
                      <div className="flex gap-1">
                        <Button size="sm" variant="ghost" aria-label="Edit" onClick={() => setForm({ open: true, client: c })}><Pencil size={14} /></Button>
                        <Button size="sm" variant="ghost" aria-label="Delete" className="hover:text-accent-red" onClick={() => setToDelete(c)}><Trash2 size={14} /></Button>
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <ClientForm open={form.open} client={form.client} onClose={() => setForm({ open: false, client: null })}
        onSaved={(c, isNew) => (isNew ? nav(`/clients/${c.id}`, { state: { analyze: true } }) : reload())} />
      <Confirm open={!!toDelete} onClose={() => setToDelete(null)} onConfirm={remove} loading={deleting} title="Delete client?"
        message={<>This permanently deletes <b>{toDelete?.name}</b> with their payments, team assignments, progress and analytics.</>} />
    </>
  );
}
