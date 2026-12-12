import { useEffect, useState } from "react";
import { GlassCard } from "../components/GlassCard";

interface Health { ok: boolean; db: string; counts?: Record<string, number>; error?: string }

/** Small diagnostic card so we can confirm the Worker and D1 are wired up. */
export function SystemStatus() {
  const [health, setHealth] = useState<Health | null>(null);
  useEffect(() => {
    fetch("/api/health").then((r) => r.json() as Promise<Health>).then(setHealth).catch((e) => setHealth({ ok: false, db: "error", error: String(e) }));
  }, []);

  const color = !health ? "bg-fg-2" : health.ok ? "bg-accent-green" : "bg-accent-red";
  return (
    <GlassCard className="mt-6">
      <div className="flex items-center justify-between">
        <h3 className="text-[17px]">System status</h3>
        <span className="inline-flex items-center gap-2 text-[13px] font-medium text-fg-2">
          <span className={`size-2 rounded-full ${color}`} />
          {!health ? "Checking…" : health.ok ? "Database connected" : "Database error"}
        </span>
      </div>
      {health?.counts && (
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
          {Object.entries(health.counts).map(([table, n]) => (
            <div key={table} className="flex items-center justify-between rounded-md bg-glass px-3 py-2 text-[13px]">
              <span className="text-fg-2">{table}</span>
              <span className="font-medium tabular-nums">{n}</span>
            </div>
          ))}
        </div>
      )}
      {health?.error && <p className="mt-3 text-[13px] text-accent-red">{health.error}</p>}
    </GlassCard>
  );
}
