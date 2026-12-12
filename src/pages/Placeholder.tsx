import { Sparkles } from "lucide-react";
import type { NavItem } from "../lib/nav";
import { GlassCard } from "../components/GlassCard";
import { PageHeader } from "../components/PageHeader";

export function Placeholder({ item, children }: { item: NavItem; children?: React.ReactNode }) {
  const Icon = item.icon;
  return (
    <>
      <PageHeader title={item.label} description={item.description} />
      <GlassCard className="flex flex-col items-center justify-center gap-4 py-20 text-center">
        <div className="glass grid size-14 place-items-center rounded-card">
          <Icon size={24} className="text-accent-blue" />
        </div>
        <div>
          <h2 className="text-[21px]">Coming soon</h2>
          <p className="mt-1 text-[15px] text-fg-2">The {item.label} workspace is being built.</p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-blue/10 px-3 py-1 text-[13px] font-medium text-accent-blue">
          <Sparkles size={13} /> In progress
        </span>
      </GlassCard>
      {children}
    </>
  );
}
