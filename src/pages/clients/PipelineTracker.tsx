import { Check } from "lucide-react";
import { STAGES, relTime } from "../../lib/format";
import { cn } from "../../lib/cn";
import type { Progress } from "./types";

export function PipelineTracker({ current, onSelect, compact }: { current?: Progress | null; onSelect?: (stage: string) => void; compact?: boolean }) {
  const idx = STAGES.findIndex((s) => s.id === current?.stage);
  return (
    <div>
      <div className="flex items-start">
        {STAGES.map((s, i) => {
          const done = i < idx;
          const active = i === idx;
          return (
            <div key={s.id} className="flex flex-1 flex-col items-center">
              <div className="flex w-full items-center">
                <div className={cn("h-[2px] flex-1 rounded-full transition-colors", i === 0 ? "opacity-0" : done || active ? "bg-accent-blue" : "bg-line")} />
                <button type="button" disabled={!onSelect} onClick={() => onSelect?.(s.id)} title={onSelect ? `Set stage: ${s.label}` : s.label}
                  className={cn("grid size-7 shrink-0 place-items-center rounded-full border-[1.5px] text-[11px] font-semibold transition-all",
                    onSelect && "hover:scale-110",
                    done && "border-accent-blue bg-accent-blue text-white",
                    active && "scale-110 text-white shadow-[0_0_0_4px_rgba(10,132,255,0.18)]",
                    !done && !active && "border-line bg-glass text-fg-2")}
                  style={active ? { background: s.color, borderColor: s.color } : undefined}>
                  {done ? <Check size={13} strokeWidth={3} /> : i + 1}
                </button>
                <div className={cn("h-[2px] flex-1 rounded-full transition-colors", i === STAGES.length - 1 ? "opacity-0" : done ? "bg-accent-blue" : "bg-line")} />
              </div>
              {!compact && <span className={cn("mt-2 px-1 text-center text-[11px] leading-tight", active ? "font-semibold text-fg" : "text-fg-2")}>{s.label}</span>}
            </div>
          );
        })}
      </div>
      {current && !compact && (
        <p className="mt-4 text-[12px] text-fg-2">
          Updated {relTime(current.updatedAt)} · {current.source === "AI_DISCORD" ? "detected by the Discord agent" : "set manually"}
          {current.notes ? ` — ${current.notes}` : ""}
        </p>
      )}
    </div>
  );
}
