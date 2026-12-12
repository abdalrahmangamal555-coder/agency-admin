import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { BookOpen, CheckCircle2, Loader2, Play, Unplug } from "lucide-react";
import { Button, Card, Confirm, Field, Input, Pill } from "../../components/ui";
import { KeyFields, SetupGuide, TestResult, useTest } from "../../components/SetupGuide";
import { SystemStatus } from "../SystemStatus";
import { api } from "../../lib/api";
import { useApi } from "../../lib/useApi";
import { refreshIntegrations, useIntegrations } from "../../lib/integrations";
import { INTEGRATION_META, type IntegrationId, type IntegrationMeta } from "../../lib/integrationMeta";
import { useAuth, isAdmin } from "../../lib/auth";
import { relTime } from "../../lib/format";

const BADGE = { connected: { color: "#30D158", label: "Connected" }, not_configured: { color: "#86868b", label: "Not configured" }, error: { color: "#FF453A", label: "Error" } };

export function Integrations() {
  const [params, setParams] = useSearchParams();
  const guide = params.get("guide") as IntegrationId | null;
  const settings = useApi<{ values: Record<string, string> }>("/settings");
  const values = settings.data?.values ?? {};
  const { viewer } = useAuth();
  const admin = isAdmin(viewer);
  const openGuide = (id: IntegrationId | null) => setParams(id ? { tab: "integrations", guide: id } : { tab: "integrations" });

  return (
    <>
      {!admin && <p className="mb-4 rounded-md bg-glass px-4 py-3 text-[13px] text-fg-2">Only owners and admins can change integrations.</p>}
      <div className="grid gap-4 md:grid-cols-2">
        {INTEGRATION_META.map((m) => <IntegrationCard key={m.id} meta={m} values={values} admin={admin} onGuide={() => openGuide(m.id)} onSaved={settings.reload} />)}
      </div>
      {admin && <ModelSettings values={values} onSaved={settings.reload} />}
      <SystemStatus />
      <SetupGuide id={admin ? guide : null} onClose={() => openGuide(null)} values={values} onSaved={settings.reload} />
    </>
  );
}

function IntegrationCard({ meta, values, admin, onGuide, onSaved }: { meta: IntegrationMeta; values: Record<string, string>; admin: boolean; onGuide: () => void; onSaved: () => void }) {
  const integrations = useIntegrations();
  const s = integrations?.[meta.id];
  const badge = BADGE[s?.status ?? "not_configured"];
  const { testing, result, test } = useTest(meta.id);
  const [confirm, setConfirm] = useState(false);
  const Icon = meta.icon;
  return (
    <section className="glass flex flex-col rounded-card p-5">
      <div className="flex items-start gap-3">
        <div className="grid size-10 shrink-0 place-items-center rounded-[12px]" style={{ background: `${meta.color}22`, color: meta.color }}><Icon size={19} /></div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-[16px]">{meta.name}</h3>
            {meta.badge && <span className="rounded-full bg-glass px-2 py-0.5 text-[11px] text-fg-2">{meta.badge}</span>}
          </div>
          <p className="mt-0.5 text-[13px] text-fg-2">{meta.tagline}</p>
        </div>
        <Pill color={badge.color}>{badge.label}</Pill>
      </div>
      <p className="mt-3 text-[12px] text-fg-2">
        Last tested: {s?.lastTested ? relTime(s.lastTested) : "never"}
        {s?.status === "error" && s.error && <span className="block text-[#FF453A]">{s.error}</span>}
      </p>
      {meta.id === "discord" && <DiscordAgent admin={admin} configured={!!s?.configured} />}
      {admin && <div className="mt-4"><KeyFields id={meta.id} values={values} onSaved={onSaved} /></div>}
      <div className="mt-4 flex flex-wrap items-center gap-2 border-t-[0.5px] border-line pt-4">
        <Button size="sm" onClick={onGuide} disabled={!admin}><BookOpen size={14} /> Setup Guide</Button>
        <Button size="sm" onClick={test} disabled={!admin || !s?.configured || testing}>{testing ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />} Test</Button>
        {s?.configured && admin && <Button size="sm" variant="ghost" className="ml-auto text-[#FF453A]" onClick={() => setConfirm(true)}><Unplug size={14} /> Disconnect</Button>}
      </div>
      {result && <div className="mt-2"><TestResult result={result} /></div>}
      <Confirm open={confirm} onClose={() => setConfirm(false)} title={`Disconnect ${meta.name}?`} confirmLabel="Disconnect"
        message="The saved key is deleted. Features that use it stop working until you add a key again."
        onConfirm={async () => { await api(`/settings/integrations/${meta.id}`, { method: "DELETE" }); setConfirm(false); onSaved(); refreshIntegrations(); }} />
    </section>
  );
}

interface RunLog { at: string; servers: number; matched: string[]; updated: Array<{ client: string; stage: string }>; skipped: number; errors: string[] }
function DiscordAgent({ admin, configured }: { admin: boolean; configured: boolean }) {
  const { data, setData } = useApi<{ lastRun: RunLog | null }>("/settings/discord");
  const [running, setRunning] = useState(false);
  const run = data?.lastRun;
  return (
    <div className="mt-3 rounded-md bg-glass px-3 py-2.5 text-[12px] text-fg-2">
      <p>Read-only — never sends messages. Runs automatically every ~30 minutes.</p>
      {run && (
        <p className="mt-1">Last run {relTime(run.at)}: {run.servers} servers, {run.matched.length} matched, {run.updated.length} stage updates
          {run.updated.length > 0 && ` (${run.updated.map((u) => `${u.client} → ${u.stage.replace(/_/g, " ").toLowerCase()}`).join(", ")})`}
          {run.errors.length > 0 && <span className="block text-[#FF453A]">{run.errors.slice(0, 2).join(" · ")}</span>}
        </p>
      )}
      {admin && configured && (
        <button className="mt-1.5 inline-flex items-center gap-1 font-medium text-accent-blue disabled:opacity-50" disabled={running}
          onClick={async () => { setRunning(true); try { setData(await api("/settings/discord/run", { body: {} })); } finally { setRunning(false); } }}>
          {running ? <Loader2 size={12} className="animate-spin" /> : <Play size={12} />} Run now
        </button>
      )}
    </div>
  );
}

function ModelSettings({ values, onSaved }: { values: Record<string, string>; onSaved: () => void }) {
  const [f, setF] = useState<Record<string, string> | null>(null);
  const v = f ?? { anthropic_model: values.anthropic_model ?? "", higgsfield_model_path: values.higgsfield_model_path ?? "", agency_name: values.agency_name ?? "" };
  const [saving, setSaving] = useState(false);
  return (
    <Card title="Advanced" className="mt-5">
      <div className="grid gap-3 md:grid-cols-3">
        <Field label="Agency name" hint="Used in the client agreement."><Input value={v.agency_name} onChange={(e) => setF({ ...v, agency_name: e.target.value })} /></Field>
        <Field label="Claude model" hint="Leave empty for the default (claude-opus-5-5)."><Input value={v.anthropic_model} placeholder="claude-opus-5-5" onChange={(e) => setF({ ...v, anthropic_model: e.target.value })} /></Field>
        <Field label="Higgsfield model path" hint="Leave empty for nano-banana-pro."><Input value={v.higgsfield_model_path} placeholder="nano-banana-pro" onChange={(e) => setF({ ...v, higgsfield_model_path: e.target.value })} /></Field>
      </div>
      <Button size="sm" variant="primary" className="mt-3" disabled={!f} loading={saving}
        onClick={async () => { setSaving(true); try { await api("/settings", { method: "PUT", body: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x.trim() || null])) }); setF(null); onSaved(); } finally { setSaving(false); } }}>Save</Button>
    </Card>
  );
}
