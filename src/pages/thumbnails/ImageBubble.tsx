import { useEffect, useState } from "react";
import { AlertTriangle, Download, Layers, RefreshCw, Star, Type } from "lucide-react";
import { api } from "../../lib/api";
import { cn } from "../../lib/cn";
import { Button } from "../../components/ui";

export interface ThumbMsg {
  id: string; role: "user" | "assistant"; content: string; imageUrl: string | null; rating: number | null;
  genPrompt: string | null; genStatus: string | null; genError: string | null; variantGroup: string | null; timestamp: string;
}

export function ImageBubble({ m, onChange, onAction, small }: { m: ThumbMsg; onChange: (m: ThumbMsg) => void; onAction: (action: "regenerate" | "variations" | "overlay", m: ThumbMsg) => void; small?: boolean }) {
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    if (m.genStatus !== "pending") return;
    let alive = true;
    const tick = async () => {
      try {
        const next = await api<ThumbMsg>(`/thumbnails/messages/${m.id}/status`);
        if (!alive) return;
        if (next.genStatus !== "pending") onChange(next);
        else timer = window.setTimeout(tick, 3000);
      } catch { timer = window.setTimeout(tick, 6000); }
    };
    let timer = window.setTimeout(tick, 2500);
    return () => { alive = false; window.clearTimeout(timer); };
  }, [m.id, m.genStatus, onChange]);

  async function rate(r: number) {
    const rating = m.rating === r ? null : r;
    onChange({ ...m, rating });
    await api(`/thumbnails/messages/${m.id}`, { method: "PATCH", body: { rating } });
  }

  if (m.genStatus === "pending") {
    return (
      <div className={cn("relative aspect-video overflow-hidden rounded-card bg-glass", small ? "w-72" : "w-full max-w-xl")}>
        <div className="absolute inset-0 animate-[shimmer_1.6s_infinite] bg-gradient-to-r from-transparent via-white/10 to-transparent" style={{ backgroundSize: "200% 100%" }} />
        <div className="absolute inset-0 grid place-items-center text-[13px] text-fg-2">Generating 4K thumbnail…</div>
      </div>
    );
  }
  if (m.genStatus === "failed") {
    return (
      <div className={cn("flex items-start gap-2 rounded-card border-[0.5px] border-accent-red/30 bg-accent-red/10 p-3 text-[13px]", small ? "w-72" : "max-w-xl")}>
        <AlertTriangle size={15} className="mt-0.5 shrink-0 text-accent-red" />
        <div className="flex-1"><div className="font-medium">Image generation failed</div><div className="text-fg-2">{m.genError}</div></div>
        <Button size="sm" variant="ghost" onClick={() => onAction("regenerate", m)}>Retry</Button>
      </div>
    );
  }
  if (!m.imageUrl) return null;
  return (
    <div className={cn("group", small ? "w-72 shrink-0" : "w-full max-w-xl")}>
      <img src={m.imageUrl} alt="Generated thumbnail" className="aspect-video w-full rounded-card object-cover shadow-lg" />
      <div className="mt-2 flex flex-wrap items-center gap-1">
        <Button size="sm" variant="ghost" loading={busy === "r"} onClick={async () => { setBusy("r"); await onAction("regenerate", m); setBusy(null); }} title="Regenerate"><RefreshCw size={13} />{!small && "Regenerate"}</Button>
        {!small && <Button size="sm" variant="ghost" loading={busy === "v"} onClick={async () => { setBusy("v"); await onAction("variations", m); setBusy(null); }}><Layers size={13} />Try 3 variations</Button>}
        <a href={m.imageUrl} download={`thumbnail-${m.id.slice(0, 8)}.png`} className="inline-flex h-8 items-center gap-1.5 rounded-sm px-3 text-[13px] font-medium text-fg-2 hover:bg-glass hover:text-fg" title="Download"><Download size={13} />{!small && "Download"}</a>
        <Button size="sm" variant="ghost" onClick={() => onAction("overlay", m)} title="Add text overlay"><Type size={13} />{!small && "Add text"}</Button>
        <div className="ml-auto flex" role="radiogroup" aria-label="Rate this thumbnail">
          {[1, 2, 3, 4, 5].map((r) => (
            <button key={r} onClick={() => rate(r)} aria-label={`${r} star${r > 1 ? "s" : ""}`} className="p-0.5">
              <Star size={15} className={cn("transition-colors", (m.rating ?? 0) >= r ? "fill-accent-orange text-accent-orange" : "text-fg-2 hover:text-accent-orange")} />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
