import { useState } from "react";
import { LogOut, Moon, Sun } from "lucide-react";
import { useTheme } from "../lib/theme";
import { useAuth } from "../lib/auth";
import { Avatar } from "./Avatar";

const ROLE_LABEL = { OWNER: "Owner", ADMIN: "Admin", MEMBER: "Member" };

/** Thin top bar: reserves space so window chrome never overlaps content, and hosts global controls. */
export function TopBar({ title }: { title: string }) {
  const { theme, toggle } = useTheme();
  const { viewer, logout } = useAuth();
  const [menu, setMenu] = useState(false);
  return (
    <header className="hairline-b sticky top-0 z-20 flex h-11 shrink-0 items-center justify-between bg-bg/60 px-6 backdrop-blur-2xl backdrop-saturate-[1.8]">
      <span className="text-[13px] font-medium text-fg-2">{title}</span>
      <div className="flex items-center gap-1">
        <button onClick={toggle} aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
          className="grid size-8 place-items-center rounded-sm text-fg-2 transition-all hover:bg-glass hover:text-fg active:scale-95">
          {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
        </button>
        {viewer && (
          <div className="relative">
            <button onClick={() => setMenu(!menu)} className="flex items-center gap-2 rounded-sm px-1.5 py-1 hover:bg-glass" aria-label="Account menu">
              <Avatar name={viewer.name} size={24} />
              <span className="hidden text-[13px] font-medium sm:inline">{viewer.name}</span>
            </button>
            {menu && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setMenu(false)} />
                <div className="glass page-in absolute right-0 top-10 z-20 w-56 rounded-md bg-surface/90 p-1.5 shadow-xl">
                  <div className="px-2.5 py-2">
                    <div className="text-[14px] font-medium">{viewer.name}</div>
                    <div className="text-[12px] text-fg-2">{viewer.email ?? "Full owner access"} · {ROLE_LABEL[viewer.role]}</div>
                  </div>
                  <button onClick={logout} className="flex w-full items-center gap-2 rounded-[8px] px-2.5 py-2 text-left text-[14px] hover:bg-glass"><LogOut size={14} /> Sign out</button>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </header>
  );
}
