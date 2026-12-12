import { useEffect, useRef, type ReactNode } from "react";
import { Sparkles } from "lucide-react";
import { Markdown } from "./Markdown";

export interface ChatMessage { id: string; role: "user" | "assistant"; content: string; timestamp?: string }

export function Typing({ label }: { label?: string }) {
  return (
    <div className="flex items-center gap-3 text-fg-2">
      <div className="grid size-7 place-items-center rounded-full bg-gradient-to-br from-accent-blue to-accent-purple text-white"><Sparkles size={13} /></div>
      <div className="flex gap-1">{[0, 1, 2].map((i) => <span key={i} className="typing-dot size-1.5 rounded-full bg-fg-2" style={{ animationDelay: `${i * 0.15}s` }} />)}</div>
      {label && <span className="text-[13px]">{label}</span>}
    </div>
  );
}

export function MessageBubble({ m, footer }: { m: ChatMessage; footer?: ReactNode }) {
  if (m.role === "user") {
    return (
      <div className="flex justify-end page-in">
        <div className="max-w-[80%] whitespace-pre-wrap rounded-[20px] rounded-br-md bg-accent-blue px-4 py-2.5 text-[15px] text-white">{m.content}</div>
      </div>
    );
  }
  return (
    <div className="flex gap-3 page-in">
      <div className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-gradient-to-br from-accent-blue to-accent-purple text-white"><Sparkles size={13} /></div>
      <div className="min-w-0 flex-1">
        <Markdown>{m.content}</Markdown>
        {footer}
      </div>
    </div>
  );
}

/** Scrolling message list that sticks to the newest message. */
export function MessageList({ children, deps }: { children: ReactNode; deps: unknown[] }) {
  const end = useRef<HTMLDivElement>(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, deps);
  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-3xl space-y-6 px-6 py-8">{children}<div ref={end} /></div>
    </div>
  );
}
