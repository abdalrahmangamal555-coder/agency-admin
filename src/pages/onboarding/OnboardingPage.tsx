import { useState } from "react";
import { Download, FileText } from "lucide-react";
import { PageHeader } from "../../components/PageHeader";
import { Button, Card, Field, Input, Select } from "../../components/ui";
import { useApi } from "../../lib/useApi";
import { PLANS } from "../../lib/format";
import type { Client } from "../clients/types";
import { agreementSections, downloadAgreement, type AgreementFields } from "./agreement";

const STEPS: Array<{ title: string; time: string; points: string[] }> = [
  { title: "Close and collect", time: "Day 0", points: [
    "Confirm the plan (Team only, Personal involved or Custom), setup fee and monthly fee in writing.",
    "Send the client agreement below, get it signed, and collect the setup fee before any work starts.",
    "Add the client in Clients with their channel URL and start date. Payments and the 30-day guarantee clock are created automatically.",
  ] },
  { title: "Kick-off call", time: "Day 1", points: [
    "Walk through the goals: target audience, current pain points, what success looks like in 90 days.",
    "Agree on volume (long-form and shorts per week), review turnaround (48h) and the main contact person.",
    "Explain the 30-day guarantee and what you need from them to hit it: footage on time and fast approvals.",
  ] },
  { title: "Access and assets", time: "Day 1–2", points: [
    "Get YouTube channel access (Manager role via YouTube Studio → Settings → Permissions).",
    "Collect brand assets: logo, fonts, colors, intro/outro, past thumbnails they liked.",
    "Create a shared footage folder and a Discord server named exactly like the client, so the Discord agent can track progress.",
  ] },
  { title: "Research and strategy", time: "Day 2–4", points: [
    "Run Analyze in the client page to get the channel summary, content style and strategy bullets.",
    "Review the Suggested Titles and Ideas, then train the AI on this client's taste with feedback.",
    "Pull a first Analytics snapshot. This is the baseline for the 30-day guarantee.",
  ] },
  { title: "Assign the team", time: "Day 3", points: [
    "In Team, assign a channel manager, editors and a thumbnail designer with their monthly cost.",
    "Check the capacity tracker so no one goes over the limit.",
    "Share the strategy, brand assets and first content calendar with the team.",
  ] },
  { title: "First upload and review", time: "Day 7–14", points: [
    "Ship the first long-form video and shorts. Move the pipeline stage as work progresses.",
    "Send a short progress note: what shipped, early numbers, what's next.",
    "Add a Daily Objective for day 21 to review the guarantee tracker together with the numbers.",
  ] },
];

export default function OnboardingPage() {
  const clients = useApi<Client[]>("/clients");
  const settings = useApi<{ values: Record<string, string> }>("/settings");
  const [f, setF] = useState<AgreementFields>({ agency: "", client: "", plan: "", setupFee: 0, monthlyFee: 0, startDate: "" });
  const agency = f.agency || settings.data?.values.agency_name || "";
  const fields = { ...f, agency };

  function pick(id: string) {
    const c = clients.data?.find((x) => x.id === id);
    if (!c) return setF({ ...f, client: "", plan: "", setupFee: 0, monthlyFee: 0, startDate: "" });
    setF({ ...f, client: c.name, plan: c.planType === "CUSTOM" ? c.customPlanLabel || "Custom" : PLANS[c.planType], setupFee: c.setupFee, monthlyFee: c.monthlyFee, startDate: c.startDate ?? "" });
  }

  return (
    <>
      <PageHeader title="Onboarding" description="How we bring a new client on board, step by step, plus the client agreement." />
      <div className="grid gap-5 xl:grid-cols-[1fr_420px]">
        <div className="space-y-4">
          {STEPS.map((s, i) => (
            <section key={s.title} className="glass rounded-card p-5">
              <div className="mb-3 flex items-center gap-3">
                <span className="grid size-7 place-items-center rounded-full bg-accent-blue/15 text-[13px] font-semibold text-accent-blue">{i + 1}</span>
                <h3 className="flex-1 text-[17px]">{s.title}</h3>
                <span className="rounded-full bg-glass px-2.5 py-0.5 text-[12px] text-fg-2">{s.time}</span>
              </div>
              <ul className="space-y-2 pl-10">
                {s.points.map((p) => <li key={p} className="list-disc text-[14px] leading-relaxed text-fg-2 marker:text-fg-2/50">{p}</li>)}
              </ul>
            </section>
          ))}
        </div>

        <div className="xl:sticky xl:top-6 xl:self-start">
          <Card title={<span className="flex items-center gap-2"><FileText size={16} className="text-accent-blue" /> Client agreement</span>}>
            <p className="mb-4 text-[13px] text-fg-2">Fill in the details (or pick a client) and download an editable Word document.</p>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Prefill from client" className="col-span-2">
                <Select defaultValue="" onChange={(e) => pick(e.target.value)}>
                  <option value="">Blank agreement</option>
                  {clients.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </Select>
              </Field>
              <Field label="Agency name" className="col-span-2"><Input value={agency} onChange={(e) => setF({ ...f, agency: e.target.value })} placeholder="Your agency" /></Field>
              <Field label="Client name" className="col-span-2"><Input value={f.client} onChange={(e) => setF({ ...f, client: e.target.value })} /></Field>
              <Field label="Plan"><Input value={f.plan} onChange={(e) => setF({ ...f, plan: e.target.value })} /></Field>
              <Field label="Start date"><Input type="date" value={f.startDate} onChange={(e) => setF({ ...f, startDate: e.target.value })} /></Field>
              <Field label="Setup fee ($)"><Input inputMode="numeric" value={f.setupFee || ""} onChange={(e) => setF({ ...f, setupFee: Number(e.target.value) || 0 })} /></Field>
              <Field label="Monthly fee ($)"><Input inputMode="numeric" value={f.monthlyFee || ""} onChange={(e) => setF({ ...f, monthlyFee: Number(e.target.value) || 0 })} /></Field>
            </div>
            <Button variant="primary" className="mt-4 w-full" onClick={() => downloadAgreement(fields)}><Download size={15} /> Download agreement (.doc)</Button>
            <details className="mt-4">
              <summary className="cursor-pointer text-[13px] font-medium text-accent-blue">Preview</summary>
              <div className="mt-3 max-h-[420px] space-y-3 overflow-auto rounded-md bg-glass p-4 text-[13px] leading-relaxed">
                {agreementSections(fields).map((s) => (
                  <div key={s.title}><h4 className="mb-1 text-[14px] font-semibold">{s.title}</h4><div className="text-fg-2" dangerouslySetInnerHTML={{ __html: s.body }} /></div>
                ))}
              </div>
            </details>
          </Card>
        </div>
      </div>
    </>
  );
}
