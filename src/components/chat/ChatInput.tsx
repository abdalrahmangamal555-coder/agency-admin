import { useEffect, useRef, useState } from "react";
import { ArrowUp } from "lucide-react";
import { cn } from "../../lib/cn";

/** Glass input bar. Enter sends, Shift+Enter inserts a newline. */
export function ChatInput({ onSend, disabled, placeholder = "Message…", autoFocus, className }: { onSend: (text: string) => void; disabled?: boolean; placeholder?: string; autoFocus?: boolean; className?: string }) {
  const [text, setText] = useState("");
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 240)}px`;
  }, [text]);
  const send = () => {
    if (!text.trim() || disabled) return;
    onSend(text.trim());
    setText("");
  };
  return (
    <div className={cn("glass flex items-end gap-2 rounded-[24px] p-2 pl-5 shadow-[0_8px_40px_rgba(0,0,0,0.25)] transition focus-within:border-accent-blue/40", className)}>
      <textarea ref={ref} rows={1} autoFocus={autoFocus} value={text} placeholder={placeholder}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }}
        className="max-h-60 flex-1 resize-none bg-transparent py-2 text-[15px] text-fg outline-none placeholder:text-fg-2" />
      <button onClick={send} disabled={!text.trim() || disabled} aria-label="Send"
        className="grid size-9 shrink-0 place-items-center rounded-full bg-accent-blue text-white transition-all hover:brightness-110 active:scale-95 disabled:bg-surface-2 disabled:text-fg-2">
        <ArrowUp size={18} strokeWidth={2.4} />
      </button>
    </div>
  );
}
