import { useEffect, useState } from "react";
import { BookOpen, RotateCcw, Trash2 } from "lucide-react";
import { ChatInput } from "./chat/ChatInput";
import { Markdown } from "./chat/Markdown";
import { MessageBubble, Typing } from "./chat/Messages";
import { NotConfigured } from "./NotConfigured";
import { Button, Confirm, Loading, Modal } from "./ui";
import { ApiError, api } from "../lib/api";
import { useIntegrations } from "../lib/integrations";
import { compact, relTime } from "../lib/format";
import { cn } from "../lib/cn";

type Scope = "THUMBNAIL_GLOBAL" | "VIDEO_GLOBAL" | "CLIENT_TITLES" | "CLIENT_IDEAS";
interface Entry { id: string; userInput: string; truncated: boolean; inputSize: number | null; learnedPrinciple: string | null; aiReply: string | null; timestamp: string }

/** Training chat: every exchange becomes a KnowledgeEntry for the scope (and client, if given). */
export function TrainingChat({ scope, clientId, placeholder, emptyText, height = "h-[560px]", compactMode }: {
  scope: Scope; clientId?: string; placeholder: string; emptyText: string; height?: string; compactMode?: boolean;
}) {
  const qs = `scope=${scope}${clientId ? `&clientId=${clientId}` : ""}`;
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [sending, setSending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notConfigured, setNotConfigured] = useState(false);
  const [summary, setSummary] = useState<{ open: boolean; text: string; loading: boolean }>({ open: false, text: "", loading: false });
  const [resetOpen, setResetOpen] = useState(false);
  const integrations = useIntegrations();

  const load = () => api<Entry[]>(`/knowledge?${qs}`).then(setEntries).catch(() => setEntries([]));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [qs]);

  async function send(content: string) {
    setError(null);
    setSending(content);
    try {
      const e = await api<Entry>("/knowledge/train", { body: { scope, clientId, content } });
      setEntries((x) => [...(x ?? []), { ...e, truncated: (e.inputSize ?? 0) > 6000 }]);
    } catch (e) {
      if (e instanceof ApiError && e.notConfigured) setNotConfigured(true);
      else setError((e as Error).message);
    } finally { setSending(null); }
  }

  async function viewKnowledge() {
    setSummary({ open: true, text: "", loading: true });
    try {
      const r = await api<{ summary: string; count: number }>("/knowledge/summary", { body: { scope, clientId } });
      setSummary({ open: true, text: r.summary || "Nothing has been trained yet.", loading: false });
    } catch (e) {
      setSummary({ open: true, text: e instanceof ApiError && e.notConfigured ? "Connect your Claude API key in Settings → Integrations to summarize knowledge." : (e as Error).message, loading: false });
    }
  }

  async function expand(e: Entry) {
    const r = await api<{ userInput: string }>(`/knowledge/entry/${e.id}`);
    setEntries((x) => x?.map((y) => (y.id === e.id ? { ...y, userInput: r.userInput, truncated: false } : y)) ?? null);
  }

  const missing = notConfigured || (integrations && !integrations.claude.configured);

  return (
    <div className={cn("flex flex-col", height)}>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span className="text-[13px] text-fg-2">{entries?.length ?? 0} {entries?.length === 1 ? "entry" : "entries"} learned</span>
        <div className="ml-auto flex gap-2">
          <Button size="sm" onClick={viewKnowledge} disabled={!entries?.length}><BookOpen size={13} />View current knowledge</Button>
          <Button size="sm" variant="danger" onClick={() => setResetOpen(true)} disabled={!entries?.length}><RotateCcw size={13} />Reset</Button>
        </div>
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto rounded-md bg-glass/50 p-4">
        {!entries ? <Loading /> : !entries.length && !sending ? (
          <p className="py-10 text-center text-[14px] text-fg-2">{emptyText}</p>
        ) : entries.map((e) => (
          <div key={e.id} className="group space-y-3">
            <div className="flex justify-end">
              <div className="max-w-[85%] rounded-[18px] rounded-br-md bg-accent-blue px-4 py-2.5 text-[14px] text-white">
                <div className="whitespace-pre-wrap break-words">{e.userInput}{e.truncated && "…"}</div>
                <div className="mt-1.5 flex items-center justify-end gap-3 text-[11px] text-white/70">
                  {(e.inputSize ?? 0) > 2000 && <span>{compact(e.inputSize)} characters</span>}
                  {e.truncated && <button className="underline" onClick={() => expand(e)}>Show all</button>}
                  <span>{relTime(e.timestamp)}</span>
                  <button aria-label="Delete entry" className="opacity-0 transition group-hover:opacity-100"
                    onClick={async () => { await api(`/knowledge/entry/${e.id}`, { method: "DELETE" }); load(); }}><Trash2 size={12} /></button>
                </div>
              </div>
            </div>
            <MessageBubble m={{ id: `${e.id}-r`, role: "assistant", content: e.aiReply ?? "" }}
              footer={e.learnedPrinciple && !compactMode ? (
                <div className="mt-2 rounded-md border-[0.5px] border-accent-green/30 bg-accent-green/10 px-3 py-2 text-[13px]">
                  <div className="mb-1 font-semibold text-accent-green">Learned principle</div>
                  <div className="whitespace-pre-line">{e.learnedPrinciple}</div>
                </div>
              ) : null} />
          </div>
        ))}
        {sending && (
          <>
            <div className="flex justify-end"><div className="max-w-[85%] truncate rounded-[18px] rounded-br-md bg-accent-blue/80 px-4 py-2.5 text-[14px] text-white">{sending.slice(0, 300)}{sending.length > 300 && "…"}</div></div>
            <Typing label={sending.length > 50000 ? "Reading a large training document…" : "Learning…"} />
          </>
        )}
        {error && <p className="text-[13px] text-accent-red">{error}</p>}
      </div>

      <div className="mt-3 space-y-2">
        {missing && <NotConfigured integration="claude" compact />}
        <ChatInput onSend={send} disabled={!!sending || !!missing} placeholder={placeholder} />
      </div>

      <Modal open={summary.open} onClose={() => setSummary({ ...summary, open: false })} title="Current knowledge" wide>
        {summary.loading ? <Loading label="Summarizing everything learned…" /> : <Markdown>{summary.text}</Markdown>}
      </Modal>
      <Confirm open={resetOpen} onClose={() => setResetOpen(false)} confirmLabel="Reset knowledge" title="Reset knowledge?"
        message="This permanently deletes every training entry in this section. The AI will forget everything it learned here."
        onConfirm={async () => { await api(`/knowledge?${qs}`, { method: "DELETE" }); setResetOpen(false); load(); }} />
    </div>
  );
}
