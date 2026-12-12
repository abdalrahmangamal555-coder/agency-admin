import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Check, CheckCircle2, Clock, Copy, ExternalLink, Loader2, X, XCircle } from "lucide-react";
import { Button, Field, Input } from "./ui";
import { api } from "../lib/api";
import { refreshIntegrations, useIntegrations } from "../lib/integrations";
import { metaOf, type IntegrationId } from "../lib/integrationMeta";
import { cn } from "../lib/cn";

export function CopyBlock({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <button onClick={() => { navigator.clipboard?.writeText(text); setDone(true); setTimeout(() => setDone(false), 1500); }}
      className="mt-1.5 flex w-full items-center justify-between gap-2 rounded-[8px] border-[0.5px] border-line bg-bg/50 px-3 py-2 text-left font-mono text-[12.5px] hover:bg-glass" title="Click to copy">
      <span className="truncate">{text}</span>
      {done ? <Check size={13} className="shrink-0 text-[#30D158]" /> : <Copy size={13} className="shrink-0 text-fg-2" />}
    </button>
  );
}

/** Key inputs that always show what's stored (masked) and save reliably. */
export function KeyFields({ id, values, onSaved }: { id: IntegrationId; values: Record<string, string>; onSaved: () => void }) {
  const meta = metaOf(id);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const dirty = Object.values(draft).some((v) => v.trim());
  async function save() {
    setSaving(true); setMsg(null);
    try {
      const body = Object.fromEntries(Object.entries(draft).filter(([, v]) => v.trim()));
      await api("/settings", { method: "PUT", body });
      setDraft({}); setMsg("Saved"); onSaved(); refreshIntegrations();
    } catch (e) { setMsg((e as Error).message); } finally { setSaving(false); }
  }
  return (
    <div className="grid gap-2.5">
      {meta.fields.map((f) => (
        <Field key={f.key} label={f.label}>
          <Input type="password" autoComplete="off" spellCheck={false} value={draft[f.key] ?? ""} onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value })}
            placeholder={values[f.key] ? `Saved: ${values[f.key]}  (type to replace)` : f.placeholder} />
        </Field>
      ))}
      <div className="flex items-center gap-2">
        <Button size="sm" variant="primary" onClick={save} loading={saving} disabled={!dirty}>Save</Button>
        {msg && <span className="text-[12px] text-fg-2">{msg}</span>}
      </div>
    </div>
  );
}

export function useTest(id: IntegrationId) {
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  async function test() {
    setTesting(true); setResult(null);
    try {
      const r = await api<{ ok: boolean; detail?: string; error?: string }>(`/settings/integrations/${id}/test`, { body: {} });
      setResult({ ok: r.ok, text: r.ok ? r.detail ?? "Connected" : r.error ?? "Failed" });
    } catch (e) { setResult({ ok: false, text: (e as Error).message }); }
    finally { setTesting(false); refreshIntegrations(); }
  }
  return { testing, result, test };
}

export function TestResult({ result }: { result: { ok: boolean; text: string } | null }) {
  if (!result) return null;
  return (
    <p className={cn("flex items-start gap-1.5 text-[13px]", result.ok ? "text-[#30D158]" : "text-[#FF453A]")}>
      {result.ok ? <CheckCircle2 size={14} className="mt-0.5 shrink-0" /> : <XCircle size={14} className="mt-0.5 shrink-0" />}{result.text}
    </p>
  );
}

/** Slide-over with numbered steps, copy blocks, a checklist and a real Test Connection. */
export function SetupGuide({ id, onClose, values, onSaved }: { id: IntegrationId | null; onClose: () => void; values: Record<string, string>; onSaved: () => void }) {
  useEffect(() => {
    if (!id) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [id, onClose]);
  if (!id) return null;
  return createPortal(<GuideBody key={id} id={id} onClose={onClose} values={values} onSaved={onSaved} />, document.body);
}

function GuideBody({ id, onClose, values, onSaved }: { id: IntegrationId; onClose: () => void; values: Record<string, string>; onSaved: () => void }) {
  const meta = metaOf(id);
  const storeKey = `guide-checklist:${id}`;
  const [checked, setChecked] = useState<number[]>(() => JSON.parse(localStorage.getItem(storeKey) ?? "[]"));
  const integrations = useIntegrations();
  const { testing, result, test } = useTest(id);
  const status = integrations?.[id];
  useEffect(() => localStorage.setItem(storeKey, JSON.stringify(checked)), [checked, storeKey]);
  const toggle = (i: number) => setChecked((c) => (c.includes(i) ? c.filter((x) => x !== i) : [...c, i]));
  const Icon = meta.icon;

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal aria-label={`${meta.name} setup guide`}>
      <div className="absolute inset-0 bg-black/40 backdrop-blur-[2px]" onClick={onClose} />
      <aside className="glass relative flex h-full w-full max-w-[460px] flex-col bg-surface/85 shadow-2xl animate-[slide-in_0.28s_cubic-bezier(0.32,0.72,0,1)]">
        <header className="hairline-b flex items-start gap-3 px-6 py-5">
          <div className="grid size-10 shrink-0 place-items-center rounded-[12px]" style={{ background: `${meta.color}22`, color: meta.color }}><Icon size={19} /></div>
          <div className="min-w-0 flex-1">
            <h2 className="text-[19px]">Set up {meta.name}</h2>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-[12px] text-fg-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-glass px-2 py-0.5"><Clock size={11} /> ~{meta.minutes} min</span>
              {meta.badge && <span className="rounded-full bg-glass px-2 py-0.5">{meta.badge}</span>}
              <span>{checked.length}/{meta.steps.length} done</span>
            </div>
          </div>
          <button onClick={onClose} aria-label="Close" className="grid size-8 place-items-center rounded-full text-fg-2 hover:bg-glass hover:text-fg"><X size={16} /></button>
        </header>
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {meta.note && <p className="mb-4 rounded-md bg-accent-blue/10 px-3 py-2.5 text-[13px] text-fg">{meta.note}</p>}
          <ol className="space-y-4">
            {meta.steps.map((s, i) => {
              const done = checked.includes(i);
              return (
                <li key={i} className="flex gap-3">
                  <button onClick={() => toggle(i)} aria-label={done ? `Uncheck step ${i + 1}` : `Mark step ${i + 1} done`}
                    className={cn("mt-0.5 grid size-6 shrink-0 place-items-center rounded-full text-[12px] font-semibold transition", done ? "bg-[#30D158] text-white" : "bg-glass text-fg-2 ring-[0.5px] ring-line hover:ring-accent-blue")}>
                    {done ? <Check size={13} strokeWidth={3} /> : i + 1}
                  </button>
                  <div className={cn("min-w-0 flex-1 text-[14px] leading-relaxed", done && "text-fg-2")}>
                    {s.text}
                    {s.link && <a href={s.link} target="_blank" rel="noreferrer" className="ml-1 inline-flex items-center gap-0.5 text-accent-blue hover:underline">Open <ExternalLink size={11} /></a>}
                    {s.code && <CopyBlock text={s.code} />}
                  </div>
                </li>
              );
            })}
          </ol>
          <div className="mt-6 rounded-md border-[0.5px] border-line bg-glass p-4">
            <h3 className="mb-3 text-[14px] font-semibold">Your keys</h3>
            <KeyFields id={id} values={values} onSaved={onSaved} />
          </div>
        </div>
        <footer className="space-y-2 border-t-[0.5px] border-line px-6 py-4">
          <TestResult result={result} />
          <Button variant="primary" className="h-10 w-full" onClick={test} disabled={testing || !status?.configured}>
            {testing ? <Loader2 size={15} className="animate-spin" /> : <CheckCircle2 size={15} />} {status?.configured ? "Test Connection" : "Save your key to test"}
          </Button>
        </footer>
      </aside>
    </div>
  );
}
