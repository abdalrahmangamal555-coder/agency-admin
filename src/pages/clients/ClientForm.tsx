import { useEffect, useState } from "react";
import { Button, Field, Input, Modal, Segmented, Select, Stepper, Textarea } from "../../components/ui";
import { api } from "../../lib/api";
import { money } from "../../lib/format";
import type { Client } from "./types";

type Plan = Client["planType"];

export function ClientForm({ open, onClose, client, onSaved }: { open: boolean; onClose: () => void; client?: Client | null; onSaved: (c: Client, isNew: boolean) => void }) {
  const isNew = !client;
  const [f, setF] = useState(() => init(client));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { if (open) { setF(init(client)); setError(""); } }, [open, client]);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((s) => ({ ...s, [k]: v }));

  async function save() {
    if (isNew && !f.channelUrl.trim()) return setError("Paste the client's YouTube channel URL.");
    setSaving(true);
    setError("");
    try {
      const body = {
        ...f,
        setupFee: Number(f.setupFee) || 0,
        monthlyFee: Number(f.monthlyFee) || 0,
        customPlanLabel: f.planType === "CUSTOM" ? f.customPlanLabel : null,
      };
      const saved = isNew
        ? await api<Client>("/clients", { body })
        : await api<Client>(`/clients/${client!.id}`, { method: "PATCH", body });
      onSaved(saved, isNew);
      onClose();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={isNew ? "Add client" : `Edit ${client?.name}`}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" loading={saving} onClick={save}>{isNew ? "Add & analyze channel" : "Save changes"}</Button></>}>
      <div className="space-y-4">
        <Field label="YouTube channel URL" hint={isNew ? "We'll pull the channel and let AI write the summary, offers and strategy." : undefined}>
          <Input autoFocus={isNew} placeholder="https://www.youtube.com/@creator" value={f.channelUrl} onChange={(e) => set("channelUrl", e.target.value)} />
        </Field>
        {!isNew && <Field label="Client name"><Input value={f.name} onChange={(e) => set("name", e.target.value)} /></Field>}

        <Field label="Plan">
          <Segmented<Plan> value={f.planType} onChange={(v) => set("planType", v)}
            options={[{ value: "TEAM_ONLY", label: "Team only" }, { value: "PERSONAL_INVOLVED", label: "Personal involved" }, { value: "CUSTOM", label: "Custom" }]} />
        </Field>

        {f.planType === "CUSTOM" ? (
          <>
            <Field label="Monthly fee" hint="Scroll or use −/+ (steps of $1,000, up to $20,000)">
              <Stepper value={Number(f.monthlyFee) || 0} onChange={(v) => set("monthlyFee", v)} step={1000} max={20000} format={money} />
            </Field>
            <Field label="Plan label"><Input placeholder="$3000 — only ideation and channel management" value={f.customPlanLabel} onChange={(e) => set("customPlanLabel", e.target.value)} /></Field>
          </>
        ) : (
          <Field label="Monthly fee ($)"><Input type="number" min={0} step={100} value={f.monthlyFee} onChange={(e) => set("monthlyFee", e.target.value === "" ? 0 : Number(e.target.value))} /></Field>
        )}

        <div className="grid grid-cols-2 gap-3">
          <Field label="Setup fee ($)"><Input type="number" min={0} step={1000} value={f.setupFee} onChange={(e) => set("setupFee", Number(e.target.value))} /></Field>
          <Field label="Start date"><Input type="date" value={f.startDate} onChange={(e) => set("startDate", e.target.value)} /></Field>
        </div>

        {!isNew && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Status">
                <Select value={f.status} onChange={(e) => set("status", e.target.value as Client["status"])}>
                  <option value="ACTIVE">Active</option><option value="CHURNED">Churned</option>
                </Select>
              </Field>
              <Field label="Google account email"><Input type="email" value={f.googleAccountEmail} onChange={(e) => set("googleAccountEmail", e.target.value)} /></Field>
            </div>
            <Field label="Discord server ID" hint="Optional — the Discord agent matches servers by name automatically.">
              <Input value={f.discordServerId} onChange={(e) => set("discordServerId", e.target.value)} />
            </Field>
            <Field label="Notes"><Textarea value={f.notes} onChange={(e) => set("notes", e.target.value)} /></Field>
          </>
        )}
        {error && <p className="text-[13px] text-accent-red">{error}</p>}
      </div>
    </Modal>
  );
}

function init(c?: Client | null) {
  return {
    name: c?.name ?? "",
    channelUrl: c?.channelUrl ?? "",
    planType: (c?.planType ?? "TEAM_ONLY") as Plan,
    customPlanLabel: c?.customPlanLabel ?? "",
    monthlyFee: c?.monthlyFee ?? 0,
    setupFee: c?.setupFee ?? 30000,
    startDate: c?.startDate?.slice(0, 10) ?? new Date().toISOString().slice(0, 10),
    status: (c?.status ?? "ACTIVE") as Client["status"],
    googleAccountEmail: c?.googleAccountEmail ?? "",
    discordServerId: c?.discordServerId ?? "",
    notes: c?.notes ?? "",
  };
}
