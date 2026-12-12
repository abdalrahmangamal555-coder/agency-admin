import { useState } from "react";
import { Link } from "react-router-dom";
import { ChevronDown, KeyRound } from "lucide-react";
import { cn } from "../lib/cn";

const GUIDES: Record<string, { name: string; steps: string[] }> = {
  claude: {
    name: "Claude API key",
    steps: [
      "Go to console.anthropic.com and sign in (or create an account).",
      "Open Settings → API Keys and click “Create Key”. Copy it.",
      "In Agency Admin open Settings → Integrations → Claude / AI API and paste the key.",
      "Click Test. Once it says Connected, this tool starts working automatically.",
    ],
  },
  youtube: {
    name: "YouTube Data API key",
    steps: [
      "Go to console.cloud.google.com and create (or pick) a project.",
      "APIs & Services → Library → enable “YouTube Data API v3”.",
      "APIs & Services → Credentials → Create credentials → API key. Copy it.",
      "Paste it in Settings → Integrations → YouTube Data API and click Test.",
    ],
  },
  higgsfield: {
    name: "Higgsfield key + secret",
    steps: [
      "Sign in at higgsfield.ai and open your account's API settings.",
      "Create an API key and copy both the key and the secret.",
      "Paste both in Settings → Integrations → Higgsfield and click Test.",
    ],
  },
  discord: {
    name: "Discord bot token",
    steps: [
      "Create an application at discord.com/developers and add a Bot.",
      "Enable MESSAGE CONTENT INTENT, copy the bot token.",
      "Invite the bot to each client server with read-only permissions.",
      "Paste the token in Settings → Integrations → Discord bot and click Test.",
    ],
  },
};

export function NotConfigured({ integration = "claude", className, compact }: { integration?: string; className?: string; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const g = GUIDES[integration] ?? GUIDES.claude;
  return (
    <div className={cn("rounded-md border-[0.5px] border-dashed border-line bg-glass p-4", className)}>
      <div className="flex items-start gap-3">
        <div className="grid size-8 shrink-0 place-items-center rounded-full bg-accent-orange/15 text-accent-orange"><KeyRound size={15} /></div>
        <div className="min-w-0 flex-1">
          <p className="text-[14px] font-medium">This tool will be available once you connect your API key</p>
          {!compact && <p className="mt-0.5 text-[13px] text-fg-2">Needs: {g.name}</p>}
          <button onClick={() => setOpen(!open)} className="mt-2 inline-flex items-center gap-1 text-[13px] font-medium text-accent-blue">
            Here's how <ChevronDown size={14} className={cn("transition-transform", open && "rotate-180")} />
          </button>
          {open && (
            <div className="mt-3 space-y-3 page-in">
              <ol className="list-decimal space-y-1.5 pl-5 text-[13px] text-fg-2">{g.steps.map((s) => <li key={s}>{s}</li>)}</ol>
              <Link to={`/settings?guide=${integration}`} className="inline-flex text-[13px] font-medium text-accent-blue hover:underline">Open Settings → Integrations →</Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
