import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { api } from "./api";

export interface Viewer { userId: string | null; role: "OWNER" | "ADMIN" | "MEMBER"; name: string; email: string | null; superAdmin: boolean }
interface AuthState { viewer: Viewer | null; setupRequired: boolean; refresh: () => Promise<void>; logout: () => Promise<void> }

const Ctx = createContext<AuthState | null>(null);
export const useAuth = () => useContext(Ctx)!;
export const isAdmin = (v: Viewer | null) => v?.role === "OWNER" || v?.role === "ADMIN";

export function AuthProvider({ children, fallback }: { children: ReactNode; fallback: (s: AuthState) => ReactNode }) {
  const [state, setState] = useState<{ viewer: Viewer | null; setupRequired: boolean } | null>(null);
  const refresh = useCallback(async () => {
    try { setState(await api<{ viewer: Viewer | null; setupRequired: boolean }>("/auth/me")); }
    catch { setState({ viewer: null, setupRequired: false }); }
  }, []);
  const logout = useCallback(async () => { await api("/auth/logout", { body: {} }); await refresh(); }, [refresh]);
  useEffect(() => {
    refresh();
    const on = () => refresh();
    window.addEventListener("auth:required", on);
    return () => window.removeEventListener("auth:required", on);
  }, [refresh]);
  if (!state) return null;
  const value = { ...state, refresh, logout };
  return <Ctx.Provider value={value}>{state.viewer ? children : fallback(value)}</Ctx.Provider>;
}
