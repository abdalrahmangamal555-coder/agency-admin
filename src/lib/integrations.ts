import { useEffect, useState } from "react";
import { api } from "./api";

export interface IntegrationState { configured: boolean; status: "connected" | "not_configured" | "error"; lastTested: string | null; error: string | null }
export type Integrations = Record<"claude" | "higgsfield" | "youtube" | "discord" | "notion", IntegrationState>;

let cache: Integrations | null = null;
const listeners = new Set<(i: Integrations) => void>();

export async function refreshIntegrations() {
  cache = await api<Integrations>("/settings/integrations");
  listeners.forEach((l) => l(cache!));
  return cache;
}

export function useIntegrations() {
  const [state, setState] = useState<Integrations | null>(cache);
  useEffect(() => {
    listeners.add(setState);
    if (!cache) refreshIntegrations().catch(() => {});
    return () => void listeners.delete(setState);
  }, []);
  return state;
}
