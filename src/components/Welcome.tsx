import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowRight, Sparkles } from "lucide-react";
import { createPortal } from "react-dom";
import { Button } from "./ui";
import { api } from "../lib/api";
import { useIntegrations } from "../lib/integrations";
import { INTEGRATION_META, TAB_NEEDS, metaOf } from "../lib/integrationMeta";
import { useAuth, isAdmin } from "../lib/auth";

/** First launch with nothing configured: full-screen welcome listing integrations in setup order. */
export function WelcomeModal() {
  const integrations = useIntegrations();
  const { viewer } = useAuth();
  const navigate = useNavigate();
  const [dismissed, setDismissed] = useState<boolean | null>(null);
  useEffect(() => { api<{ values: Record<string, string> }>("/settings").then((s) => setDismissed(!!s.values.welcome_dismissed)).catch(() => setDismissed(true)); }, []);
  const nothing = integrations && Object.values(integrations).every((i) => !i.configured);
  if (!isAdmin(viewer) || dismissed !== false || !nothing) return null;

  const dismiss = () => { setDismissed(true); api("/settings", { method: "PUT", body: { welcome_dismissed: "1" } }).catch(() => {}); };
  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/55 p-4 backdrop-blur-md" role="dialog" aria-modal aria-label="Welcome">
      <div className="glass page-in w-full max-w-xl rounded-modal bg-surface/85 p-8">
        <div className="mb-1 grid size-11 place-items-center rounded-[14px] bg-gradient-to-br from-[#0A84FF] to-[#BF5AF2] text-white"><Sparkles size={20} /></div>
        <h1 className="mt-4 text-[28px] leading-tight">Welcome to Agency Admin</h1>
        <p className="mt-2 text-[15px] text-fg-2">Connect your tools to unlock the AI features. Everything else (clients, money, calendar, team, leads) already works.</p>
        <ol className="mt-6 space-y-2">
          {INTEGRATION_META.map((m, i) => {
            const Icon = m.icon;
            return (
              <li key={m.id} className="flex items-center gap-3 rounded-md bg-glass px-3 py-2.5">
                <span className="w-4 text-center text-[12px] text-fg-2">{i + 1}</span>
                <span className="grid size-8 place-items-center rounded-[10px]" style={{ background: `${m.color}22`, color: m.color }}><Icon size={16} /></span>
                <span className="flex-1"><span className="block text-[14px] font-medium">{m.name}</span><span className="text-[12px] text-fg-2">{m.tagline}</span></span>
                <span className={`rounded-full px-2 py-0.5 text-[11px] ${m.id === "claude" ? "bg-accent-orange/15 text-accent-orange" : "bg-glass text-fg-2"}`}>{m.id === "claude" ? "Required" : m.badge ?? `~${m.minutes} min`}</span>
              </li>
            );
          })}
        </ol>
        <div className="mt-7 flex items-center justify-end gap-2">
          <Button variant="ghost" onClick={dismiss}>Skip for now</Button>
          <Button variant="primary" className="h-10 px-5" onClick={() => { dismiss(); navigate("/settings?tab=integrations&guide=claude"); }}>Get Started <ArrowRight size={15} /></Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** Small banner on tabs whose integration isn't configured. */
export function FeatureBanner() {
  const { pathname } = useLocation();
  const integrations = useIntegrations();
  const key = Object.keys(TAB_NEEDS).find((p) => pathname.startsWith(p));
  if (!key || !integrations) return null;
  const missing = TAB_NEEDS[key].filter((id) => !integrations[id].configured);
  if (!missing.length) return null;
  const m = metaOf(missing[0]);
  return (
    <div className="hairline-b flex items-center gap-2 bg-accent-orange/10 px-6 py-2 text-[13px]">
      <span className="size-1.5 shrink-0 rounded-full bg-accent-orange" />
      <span className="text-fg">This feature requires <b className="font-medium">{missing.map((id) => metaOf(id).name).join(" and ")}</b> to be configured.</span>
      <Link to={`/settings?tab=integrations&guide=${m.id}`} className="ml-auto inline-flex shrink-0 items-center gap-1 font-medium text-accent-blue hover:underline">Set it up now <ArrowRight size={13} /></Link>
    </div>
  );
}
