import { useState, type ReactNode } from "react";
import { Table2, LineChart as LineIcon } from "lucide-react";
import { cn } from "../lib/cn";

export const SERIES = (n: number) => `var(--series-${n})`;
export const axisProps = {
  tick: { fill: "var(--text-2)", fontSize: 12 },
  axisLine: false,
  tickLine: false,
} as const;
export const gridProps = { stroke: "var(--border)", strokeDasharray: "0", vertical: false } as const;

export const monthLabel = (m: string) =>
  new Date(`${m}-01T00:00:00`).toLocaleDateString("en-US", { month: "short" });

/** Glass tooltip: text stays in text inks, the swatch carries identity. */
interface TipProps { active?: boolean; payload?: Array<{ dataKey?: unknown; name?: unknown; value?: unknown; color?: string }>; label?: unknown; format?: (v: number) => string; labelFormat?: (l: string) => string }
export function GlassTooltip({ active, payload, label, format, labelFormat }: TipProps) {
  if (!active || !payload?.length) return null;
  return (
    <div className="glass rounded-md bg-surface/90 px-3 py-2 text-[12px] shadow-lg">
      <div className="mb-1 font-medium text-fg">{labelFormat ? labelFormat(String(label)) : String(label ?? "")}</div>
      {payload.map((p) => (
        <div key={String(p.dataKey)} className="flex items-center gap-2 text-fg-2">
          <span className="size-2 rounded-full" style={{ background: p.color }} />
          <span>{String(p.name ?? "")}</span>
          <span className="ml-auto pl-3 font-medium tabular-nums text-fg">{p.value == null ? "—" : format ? format(Number(p.value)) : String(p.value)}</span>
        </div>
      ))}
    </div>
  );
}

export function Legend({ items }: { items: Array<{ label: string; color: string }> }) {
  return (
    <div className="flex flex-wrap gap-3 text-[12px] text-fg-2">
      {items.map((i) => <span key={i.label} className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full" style={{ background: i.color }} />{i.label}</span>)}
    </div>
  );
}

/** Card with a chart and a table view of the same data. */
export function ChartCard<T extends Record<string, unknown>>({ title, subtitle, legend, rows, columns, children, height = 240, className }: {
  title: string; subtitle?: ReactNode; legend?: ReactNode; rows: T[];
  columns: Array<{ key: keyof T; label: string; format?: (v: unknown, row: T) => string }>;
  children: ReactNode; height?: number; className?: string;
}) {
  const [table, setTable] = useState(false);
  return (
    <section className={cn("glass rounded-card p-5", className)}>
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <h3 className="text-[17px]">{title}</h3>
          {subtitle && <p className="mt-0.5 text-[13px] text-fg-2">{subtitle}</p>}
        </div>
        <div className="flex items-center gap-3">
          {legend}
          <button onClick={() => setTable(!table)} aria-label={table ? "Show chart" : "Show table"} title={table ? "Show chart" : "Show table"}
            className="grid size-7 place-items-center rounded-[8px] text-fg-2 hover:bg-glass hover:text-fg">
            {table ? <LineIcon size={14} /> : <Table2 size={14} />}
          </button>
        </div>
      </div>
      {table ? (
        <div className="overflow-auto" style={{ maxHeight: height }}>
          <table className="w-full text-[13px]">
            <thead><tr className="text-left text-fg-2">{columns.map((c) => <th key={String(c.key)} className="pb-2 font-medium">{c.label}</th>)}</tr></thead>
            <tbody>{rows.map((r, i) => (
              <tr key={i} className="border-t-[0.5px] border-line">{columns.map((c) => <td key={String(c.key)} className="py-1.5 tabular-nums">{c.format ? c.format(r[c.key], r) : String(r[c.key] ?? "—")}</td>)}</tr>
            ))}</tbody>
          </table>
        </div>
      ) : <div style={{ height }}>{children}</div>}
    </section>
  );
}
