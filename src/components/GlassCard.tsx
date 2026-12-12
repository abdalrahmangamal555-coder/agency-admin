import type { HTMLAttributes } from "react";
import { cn } from "../lib/cn";

export function GlassCard({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("glass rounded-card p-6 transition-colors duration-300", className)} {...props} />;
}
