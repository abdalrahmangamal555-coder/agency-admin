import { Bot, Image, MessagesSquare, NotebookText, SquarePlay as PlaySquare, type LucideIcon } from "lucide-react";

export type IntegrationId = "claude" | "higgsfield" | "youtube" | "discord" | "notion";
export interface GuideStep { text: string; code?: string; link?: string }
export interface IntegrationMeta {
  id: IntegrationId; name: string; icon: LucideIcon; color: string; tagline: string; minutes: number;
  badge?: "Required" | "Optional"; note?: string;
  fields: Array<{ key: string; label: string; placeholder: string }>;
  steps: GuideStep[];
}

export const INTEGRATION_META: IntegrationMeta[] = [
  {
    id: "claude", name: "Claude / AI API", icon: Bot, color: "#D97757", minutes: 2, badge: "Required",
    tagline: "Powers ideation, thumbnails, channel analysis and the Discord agent.",
    note: "Set this up first — it powers ideation, thumbnails, channel analysis, and the Discord agent.",
    fields: [{ key: "anthropic_api_key", label: "Anthropic API key", placeholder: "sk-ant-…" }],
    steps: [
      { text: "Open the Anthropic Console and sign in (or create an account).", link: "https://console.anthropic.com/settings/keys" },
      { text: "Add a payment method under Billing so the key can make requests." },
      { text: "Go to Settings → API Keys and click “Create Key”. Name it", code: "agency-admin" },
      { text: "Copy the key (it starts with sk-ant-) and paste it below, then Save." },
      { text: "Click Test Connection. A green Connected badge means every AI tool is live." },
    ],
  },
  {
    id: "higgsfield", name: "Higgsfield", icon: Image, color: "#BF5AF2", minutes: 3,
    tagline: "Generates 4K thumbnails inside the Thumbnails chat.",
    fields: [
      { key: "higgsfield_api_key", label: "API key", placeholder: "Key ID" },
      { key: "higgsfield_secret", label: "API secret", placeholder: "Secret" },
    ],
    steps: [
      { text: "Sign in at Higgsfield and open the API / Cloud dashboard.", link: "https://cloud.higgsfield.ai" },
      { text: "Create a new API key. You'll get a key ID and a secret — copy both now (the secret is shown once)." },
      { text: "Paste the key ID and secret below, then Save." },
      { text: "Make sure your account has credits; image generation is billed by Higgsfield." },
      { text: "Click Test Connection. Then try “Generate” in the Thumbnails tab." },
    ],
  },
  {
    id: "youtube", name: "YouTube Data API", icon: PlaySquare, color: "#FF453A", minutes: 5,
    tagline: "Pulls channel stats, recent uploads and top videos for Analytics and suggestions.",
    fields: [{ key: "youtube_api_key", label: "API key", placeholder: "AIza…" }],
    steps: [
      { text: "Open Google Cloud Console and create a project (or pick one).", link: "https://console.cloud.google.com/projectcreate" },
      { text: "APIs & Services → Library → search and enable", code: "YouTube Data API v3", link: "https://console.cloud.google.com/apis/library/youtube.googleapis.com" },
      { text: "APIs & Services → Credentials → Create credentials → API key.", link: "https://console.cloud.google.com/apis/credentials" },
      { text: "Optional but recommended: Edit the key → API restrictions → restrict to YouTube Data API v3." },
      { text: "Paste the key below, Save, then Test Connection. The free quota (10,000 units/day) is plenty." },
    ],
  },
  {
    id: "discord", name: "Discord bot", icon: MessagesSquare, color: "#5865F2", minutes: 5,
    tagline: "Reads team chat to update each client's production stage automatically.",
    note: "Read-only: the bot never sends messages. Runs every ~30 minutes and matches each server's name to a client name.",
    fields: [{ key: "discord_bot_token", label: "Bot token", placeholder: "MTA…" }],
    steps: [
      { text: "Open the Discord Developer Portal → New Application, name it", code: "Agency Admin", link: "https://discord.com/developers/applications" },
      { text: "Bot tab → Reset Token → copy the token. Paste it below and Save." },
      { text: "Still in the Bot tab, under Privileged Gateway Intents turn ON “MESSAGE CONTENT INTENT” and save." },
      { text: "OAuth2 → URL Generator: scope “bot”; permissions only “View Channels” and “Read Message History”. Or use this permissions value:", code: "66560" },
      { text: "Open the generated URL and add the bot to each client's server. Name each server exactly like the client in Agency Admin." },
      { text: "Click Test Connection — it shows how many servers the bot can see." },
    ],
  },
  {
    id: "notion", name: "Notion", icon: NotebookText, color: "#A1A1A6", minutes: 4, badge: "Optional",
    tagline: "Optional: connect a workspace for future docs sync.",
    fields: [{ key: "notion_token", label: "Internal integration secret", placeholder: "ntn_… or secret_…" }],
    steps: [
      { text: "Open Notion → Settings → Connections → Develop or manage integrations.", link: "https://www.notion.so/profile/integrations" },
      { text: "New integration → type Internal → pick your workspace → Save." },
      { text: "Copy the Internal Integration Secret and paste it below, then Save." },
      { text: "In Notion, open each page to share → ••• → Connections → add your integration." },
      { text: "Click Test Connection." },
    ],
  },
];
export const metaOf = (id: string) => INTEGRATION_META.find((m) => m.id === id)!;

/** Which integrations each tab depends on (for the "requires …" banner). */
export const TAB_NEEDS: Record<string, IntegrationId[]> = {
  "/clients": ["claude"],
  "/ideation": ["claude"],
  "/thumbnails": ["claude", "higgsfield"],
  "/analytics": ["youtube"],
};
