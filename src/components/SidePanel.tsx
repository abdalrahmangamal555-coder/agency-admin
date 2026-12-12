import type { ReactNode } from "react";
import { PanelRightClose, PanelRightOpen } from "lucide-react";
import { cn } from "../lib/cn";

/** Collapsible panel on the right edge of a full-bleed page. */
export function SidePanel({ open, onToggle, title, children, actions }: { open: boolean; onToggle: () => void; title: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <>
      <button onClick={onToggle} aria-label={open ? "Hide panel" : "Show panel"} title={open ? "Hide panel" : "Show panel"}
        className={cn("absolute top-3 z-10 grid size-8 place-items-center rounded-sm text-fg-2 transition-all hover:bg-glass hover:text-fg", open ? "right-[292px]" : "right-3")}>
        {open ? <PanelRightClose size={17} /> : <PanelRightOpen size={17} />}
      </button>
      <aside className={cn("flex h-full shrink-0 flex-col overflow-hidden border-l-[0.5px] border-line bg-bg/40 backdrop-blur-2xl transition-[width] duration-300", open ? "w-[280px]" : "w-0 border-l-0")}>
        <div className="flex w-[280px] items-center justify-between px-4 pt-4 pb-2">
          <h3 className="text-[15px]">{title}</h3>
          {actions}
        </div>
        <div className="w-[280px] flex-1 overflow-y-auto px-2 pb-4">{children}</div>
      </aside>
    </>
  );
}
