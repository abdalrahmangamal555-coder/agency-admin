import { useEffect, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { createPortal } from "react-dom";
import { Loader2, X } from "lucide-react";
import { cn } from "../lib/cn";

type Variant = "primary" | "secondary" | "ghost" | "danger";
const VARIANTS: Record<Variant, string> = {
  primary: "bg-accent-blue text-white hover:brightness-110",
  secondary: "glass text-fg hover:bg-glass-hover",
  ghost: "text-fg-2 hover:bg-glass hover:text-fg",
  danger: "bg-accent-red/15 text-accent-red hover:bg-accent-red/25",
};

export function Button({ variant = "secondary", size = "md", loading, className, children, disabled, ...props }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: "sm" | "md"; loading?: boolean }) {
  return (
    <button
      disabled={disabled || loading}
      className={cn(
        "inline-flex items-center justify-center gap-1.5 rounded-sm font-medium transition-all duration-200 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50",
        size === "sm" ? "h-8 px-3 text-[13px]" : "h-9 px-4 text-[14px]",
        VARIANTS[variant], className,
      )}
      {...props}
    >
      {loading && <Loader2 size={14} className="animate-spin" />}
      {children}
    </button>
  );
}

const fieldCls = "rounded-md border-[0.5px] border-line bg-glass px-3 text-[15px] text-fg placeholder:text-fg-2/70 outline-none transition focus:border-accent-blue/60 focus:ring-2 focus:ring-accent-blue/20";

const width = (c?: string) => (/(^|\s)!?w-/.test(c ?? "") ? "" : "w-full");
export const Input = ({ className, ...p }: InputHTMLAttributes<HTMLInputElement>) => <input className={cn(fieldCls, width(className), "h-10", className)} {...p} />;
export const Textarea = ({ className, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea className={cn(fieldCls, width(className), "min-h-24 py-2.5", className)} {...p} />;
export const Select = ({ className, children, ...p }: SelectHTMLAttributes<HTMLSelectElement>) => (
  <select className={cn(fieldCls, width(className), "h-10 appearance-none bg-[length:12px] bg-[right_12px_center] bg-no-repeat pr-8", className)}
    style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 12'%3E%3Cpath d='M3 4.5l3 3 3-3' stroke='%2386868b' fill='none' stroke-width='1.5'/%3E%3C/svg%3E\")" }}
    {...p}>{children}</select>
);

export function Field({ label, hint, children, className }: { label: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={cn("block", className)}>
      <span className="mb-1.5 block text-[13px] font-medium text-fg-2">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[12px] text-fg-2">{hint}</span>}
    </label>
  );
}

export function Modal({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal>
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm animate-[page-in_0.2s_ease]" onClick={onClose} />
      <div className={cn("glass relative flex max-h-[90vh] w-full flex-col rounded-modal bg-surface/80 page-in", wide ? "max-w-3xl" : "max-w-lg")}>
        <div className="flex items-center justify-between px-6 pt-5 pb-3">
          <h2 className="text-[20px]">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="grid size-8 place-items-center rounded-full text-fg-2 hover:bg-glass hover:text-fg"><X size={16} /></button>
        </div>
        <div className="overflow-y-auto px-6 pb-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t-[0.5px] border-line px-6 py-4">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

export function Confirm({ open, onClose, onConfirm, title, message, confirmLabel = "Delete", loading }: { open: boolean; onClose: () => void; onConfirm: () => void; title: string; message: ReactNode; confirmLabel?: string; loading?: boolean }) {
  return (
    <Modal open={open} onClose={onClose} title={title}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="danger" loading={loading} onClick={onConfirm}>{confirmLabel}</Button></>}>
      <p className="text-[15px] text-fg-2">{message}</p>
    </Modal>
  );
}

export function Pill({ color, children, className }: { color: string; children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[12px] font-medium", className)}
      style={{ color, background: `${color}1f` }}>
      <span className="size-1.5 rounded-full" style={{ background: color }} />
      {children}
    </span>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn("animate-spin text-fg-2", className)} size={18} />;
}

export function Loading({ label = "Loading…" }: { label?: string }) {
  return <div className="flex items-center justify-center gap-2 py-16 text-[14px] text-fg-2"><Spinner />{label}</div>;
}

export function StatCard({ label, value, sub, accent, icon }: { label: string; value: ReactNode; sub?: ReactNode; accent?: string; icon?: ReactNode }) {
  return (
    <div className="glass rounded-card p-5">
      <div className="flex items-center justify-between text-[13px] font-medium text-fg-2">
        {label}
        {icon && <span style={{ color: accent }}>{icon}</span>}
      </div>
      <div className="mt-2 text-[28px] font-semibold tracking-[-0.02em] tabular-nums" style={{ color: accent }}>{value}</div>
      {sub && <div className="mt-1 text-[13px] text-fg-2">{sub}</div>}
    </div>
  );
}

export function Card({ title, action, children, className }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("glass rounded-card p-5", className)}>
      {(title || action) && (
        <div className="mb-4 flex items-center justify-between gap-3">
          {title && <h3 className="text-[17px]">{title}</h3>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function EmptyState({ icon, title, body, action }: { icon?: ReactNode; title: string; body?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 py-14 text-center">
      {icon && <div className="glass grid size-12 place-items-center rounded-card text-accent-blue">{icon}</div>}
      <div>
        <h3 className="text-[17px]">{title}</h3>
        {body && <p className="mt-1 max-w-sm text-[14px] text-fg-2">{body}</p>}
      </div>
      {action}
    </div>
  );
}

export function Segmented<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: Array<{ value: T; label: string }> }) {
  return (
    <div className="inline-flex rounded-sm bg-glass p-0.5 border-[0.5px] border-line">
      {options.map((o) => (
        <button key={o.value} onClick={() => onChange(o.value)}
          className={cn("h-7 rounded-[8px] px-3 text-[13px] font-medium transition-all", value === o.value ? "bg-surface-2 text-fg shadow-sm" : "text-fg-2 hover:text-fg")}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Number wheel / stepper. */
export function Stepper({ value, onChange, step, min = 0, max, format }: { value: number; onChange: (v: number) => void; step: number; min?: number; max: number; format: (n: number) => string }) {
  const clamp = (n: number) => Math.max(min, Math.min(max, n));
  return (
    <div className="flex items-center gap-2"
      onWheel={(e) => { e.preventDefault(); onChange(clamp(value + (e.deltaY < 0 ? step : -step))); }}>
      <Button type="button" variant="secondary" className="w-10 px-0" onClick={() => onChange(clamp(value - step))} disabled={value <= min}>−</Button>
      <div className="glass flex h-10 min-w-32 flex-1 items-center justify-center rounded-md text-[17px] font-semibold tabular-nums">{format(value)}</div>
      <Button type="button" variant="secondary" className="w-10 px-0" onClick={() => onChange(clamp(value + step))} disabled={value >= max}>+</Button>
    </div>
  );
}

export function useToggle(initial = false) {
  const [v, setV] = useState(initial);
  return [v, () => setV((x) => !x), setV] as const;
}
