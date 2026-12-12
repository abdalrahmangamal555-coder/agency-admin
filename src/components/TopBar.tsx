import { Moon, Sun } from "lucide-react";
import { useTheme } from "../lib/theme";

/** Thin top bar: reserves space so window chrome never overlaps content, and hosts global controls. */
export function TopBar({ title }: { title: string }) {
  const { theme, toggle } = useTheme();
  return (
    <header className="hairline-b sticky top-0 z-20 flex h-11 shrink-0 items-center justify-between bg-bg/60 px-6 backdrop-blur-2xl backdrop-saturate-[1.8]">
      <span className="text-[13px] font-medium text-fg-2">{title}</span>
      <button
        onClick={toggle}
        aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
        className="grid size-8 place-items-center rounded-sm text-fg-2 transition-all hover:bg-glass hover:text-fg active:scale-95"
      >
        {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
      </button>
    </header>
  );
}
