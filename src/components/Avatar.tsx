import { cn } from "../lib/cn";

export function Avatar({ src, name, size = 40, className }: { src?: string | null; name: string; size?: number; className?: string }) {
  const initials = name.split(/\s+/).map((w) => w[0]).filter(Boolean).slice(0, 2).join("").toUpperCase();
  return src ? (
    <img src={src} alt="" referrerPolicy="no-referrer" className={cn("shrink-0 rounded-full object-cover", className)} style={{ width: size, height: size }} />
  ) : (
    <div className={cn("grid shrink-0 place-items-center rounded-full bg-gradient-to-br from-accent-blue/70 to-accent-purple/70 font-semibold text-white", className)}
      style={{ width: size, height: size, fontSize: size * 0.36 }}>{initials || "?"}</div>
  );
}
