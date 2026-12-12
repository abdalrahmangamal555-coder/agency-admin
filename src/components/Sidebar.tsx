import { NavLink } from "react-router-dom";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { NAV } from "../lib/nav";
import { cn } from "../lib/cn";

export function Sidebar({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  return (
    <aside
      className={cn(
        "hairline-r flex h-full shrink-0 flex-col bg-bg transition-[width] duration-300 ease-[cubic-bezier(0.2,0.8,0.2,1)]",
        collapsed ? "w-[72px]" : "w-[260px]",
      )}
    >
      {/* Brand */}
      <div className={cn("flex h-16 items-center gap-3 px-5", collapsed && "justify-center px-0")}>
        <div className="grid size-8 shrink-0 place-items-center rounded-md bg-gradient-to-br from-accent-blue via-accent-teal to-accent-purple text-[13px] font-semibold text-white">
          A
        </div>
        {!collapsed && <span className="truncate text-[17px] font-semibold tracking-[-0.02em]">Agency Admin</span>}
      </div>

      {/* Nav */}
      <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-2">
        {NAV.map(({ path, label, icon: Icon }) => (
          <NavLink
            key={path}
            to={path}
            end={path === "/"}
            title={collapsed ? label : undefined}
            className={({ isActive }) =>
              cn(
                "group flex h-10 items-center gap-3 rounded-md px-3 text-[15px] font-medium transition-all duration-200",
                collapsed && "justify-center px-0",
                isActive ? "glass text-fg" : "text-fg-2 hover:bg-glass hover:text-fg",
              )
            }
          >
            {({ isActive }) => (
              <>
                <Icon
                  size={18}
                  strokeWidth={isActive ? 2.2 : 1.8}
                  className={cn("shrink-0 transition-colors", isActive && "text-accent-blue")}
                />
                {!collapsed && <span className="truncate">{label}</span>}
              </>
            )}
          </NavLink>
        ))}
      </nav>

      {/* Collapse toggle */}
      <div className="p-3">
        <button
          onClick={onToggle}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className={cn(
            "flex h-10 w-full items-center gap-3 rounded-sm px-3 text-[13px] font-medium text-fg-2 transition-colors hover:bg-glass hover:text-fg",
            collapsed && "justify-center px-0",
          )}
        >
          {collapsed ? <PanelLeftOpen size={18} /> : <><PanelLeftClose size={18} /><span>Collapse</span></>}
        </button>
      </div>
    </aside>
  );
}
