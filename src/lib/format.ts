export const STAGES = [
  { id: "WAITING_FOR_FOOTAGE", label: "Waiting for footage", color: "#86868b" },
  { id: "FILMING", label: "Filming", color: "#64D2FF" },
  { id: "EDITING_SHORT_FORM", label: "Editing short-form", color: "#0A84FF" },
  { id: "EDITING_LONG_FORM", label: "Editing long-form", color: "#5E5CE6" },
  { id: "DESIGNING_THUMBNAIL", label: "Designing thumbnail", color: "#BF5AF2" },
  { id: "IN_REVIEW", label: "In review", color: "#FF9F0A" },
  { id: "UPLOADING", label: "Uploading", color: "#FFD60A" },
  { id: "PUBLISHED", label: "Published", color: "#30D158" },
] as const;
export const stageOf = (id?: string | null) => STAGES.find((s) => s.id === id);

export const PLANS: Record<string, string> = {
  TEAM_ONLY: "Team only",
  PERSONAL_INVOLVED: "Personal involved",
  CUSTOM: "Custom",
};
export const ROLES: Record<string, string> = {
  CHANNEL_MANAGER: "Channel manager",
  SHORT_FORM_EDITOR: "Short-form editor",
  LONG_FORM_EDITOR: "Long-form editor",
  THUMBNAIL_DESIGNER: "Thumbnail designer",
};
export const PAYMENT_COLORS: Record<string, string> = { PAID: "#30D158", PENDING: "#FF9F0A", OVERDUE: "#FF453A" };

export const money = (n: number | null | undefined) =>
  `$${Math.round(n ?? 0).toLocaleString("en-US")}`;
export const compact = (n: number | null | undefined) =>
  Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(n ?? 0);
export const date = (s?: string | null) =>
  s ? new Date(s.length === 10 ? `${s}T00:00:00` : s).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "—";
export const relTime = (s?: string | null) => {
  if (!s) return "never";
  const diff = (Date.now() - new Date(s).getTime()) / 1000;
  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
};
export const daysSince = (s?: string | null) =>
  s ? Math.floor((Date.now() - new Date(`${s.slice(0, 10)}T00:00:00`).getTime()) / 86400000) : 0;
export const parseJson = <T,>(s: unknown, fallback: T): T => {
  if (typeof s !== "string" || !s) return fallback;
  try { return JSON.parse(s) as T; } catch { return fallback; }
};
