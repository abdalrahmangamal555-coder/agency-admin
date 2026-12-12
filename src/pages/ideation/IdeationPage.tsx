import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Plus, Search, Trash2 } from "lucide-react";
import { ChatInput } from "../../components/chat/ChatInput";
import { MessageBubble, MessageList, Typing, type ChatMessage } from "../../components/chat/Messages";
import { SidePanel } from "../../components/SidePanel";
import { NotConfigured } from "../../components/NotConfigured";
import { Input, Select } from "../../components/ui";
import { ApiError, api } from "../../lib/api";
import { useApi } from "../../lib/useApi";
import { useIntegrations } from "../../lib/integrations";
import { usePersistentBool } from "../../lib/theme";
import { relTime } from "../../lib/format";
import { cn } from "../../lib/cn";
import type { Client } from "../clients/types";

interface Thread { id: string; title: string; clientId: string | null; clientName: string | null; createdAt: string; lastAt: string | null }

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
};

export default function IdeationPage() {
  const [params, setParams] = useSearchParams();
  const threadId = params.get("t");
  const [panelOpen, setPanelOpen] = usePersistentBool("ideation-panel", true);
  const [q, setQ] = useState("");
  const threads = useApi<Thread[]>("/ideation/threads");
  const clients = useApi<Client[]>("/clients");
  const integrations = useIntegrations();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notConfigured, setNotConfigured] = useState(false);
  const [newClientId, setNewClientId] = useState("");

  const current = threads.data?.find((t) => t.id === threadId) ?? null;
  const shown = useMemo(() => (threads.data ?? []).filter((t) => !q || t.title.toLowerCase().includes(q.toLowerCase()) || t.clientName?.toLowerCase().includes(q.toLowerCase())), [threads.data, q]);

  useEffect(() => {
    setError(null);
    if (!threadId) return setMessages([]);
    api<{ messages: ChatMessage[] }>(`/ideation/threads/${threadId}`).then((r) => setMessages(r.messages)).catch(() => setMessages([]));
  }, [threadId]);

  async function send(content: string) {
    setError(null);
    const optimistic: ChatMessage = { id: `tmp-${Date.now()}`, role: "user", content };
    setMessages((m) => [...m, optimistic]);
    setSending(true);
    try {
      const r = await api<{ thread: Thread; messages: ChatMessage[] }>("/ideation/chat", { body: { threadId, content, clientId: newClientId || undefined } });
      setMessages(r.messages);
      if (!threadId) setParams({ t: r.thread.id });
      threads.reload();
    } catch (e) {
      setMessages((m) => m.filter((x) => x.id !== optimistic.id));
      if (e instanceof ApiError && e.notConfigured) setNotConfigured(true);
      else setError((e as Error).message);
    } finally {
      setSending(false);
    }
  }

  async function tag(clientId: string) {
    if (!current) return setNewClientId(clientId);
    await api(`/ideation/threads/${current.id}`, { method: "PATCH", body: { clientId: clientId || null } });
    threads.reload();
  }

  async function remove(t: Thread) {
    await api(`/ideation/threads/${t.id}`, { method: "DELETE" });
    if (t.id === threadId) setParams({});
    threads.reload();
  }

  const missing = notConfigured || (integrations && !integrations.claude.configured);
  const empty = !threadId && !messages.length;
  const clientSelect = (
    <Select className="h-8 w-48 rounded-full text-[13px]" value={current ? current.clientId ?? "" : newClientId} onChange={(e) => tag(e.target.value)}>
      <option value="">No client tag</option>
      {(clients.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
    </Select>
  );

  return (
    <>
      <div className="flex min-w-0 flex-1 flex-col">
        {empty ? (
          <div className="flex flex-1 flex-col items-center justify-center px-6 pb-24">
            <h1 className="mb-2 text-[34px]">{greeting()}.</h1>
            <p className="mb-8 text-[15px] text-fg-2">What are we ideating today?</p>
            <div className="w-full max-w-2xl space-y-3">
              {missing && <NotConfigured integration="claude" />}
              <ChatInput autoFocus onSend={send} disabled={sending || !!missing} placeholder="Ask for titles, hooks, angles — or paste a YouTube URL…" />
              <div className="flex justify-center">{clientSelect}</div>
              {sending && <div className="flex justify-center pt-4"><Typing label="Thinking…" /></div>}
              {error && <p className="text-center text-[13px] text-accent-red">{error}</p>}
            </div>
          </div>
        ) : (
          <>
            <div className="flex h-14 shrink-0 items-center gap-3 px-6 pr-16">
              <h2 className="min-w-0 flex-1 truncate text-[15px]">{current?.title ?? "New thread"}</h2>
              {clientSelect}
            </div>
            <MessageList deps={[messages.length, sending]}>
              {messages.map((m) => <MessageBubble key={m.id} m={m} />)}
              {sending && <Typing label="Thinking… (may search the web or read your clients)" />}
              {error && <p className="text-[13px] text-accent-red">{error}</p>}
            </MessageList>
            <div className="mx-auto w-full max-w-3xl space-y-2 px-6 pb-6">
              {missing && <NotConfigured integration="claude" compact />}
              <ChatInput onSend={send} disabled={sending || !!missing} placeholder="Reply…" />
              <p className="text-center text-[11px] text-fg-2">Enter to send · Shift+Enter for a new line</p>
            </div>
          </>
        )}
      </div>

      <SidePanel open={panelOpen} onToggle={() => setPanelOpen(!panelOpen)} title="Threads"
        actions={<button onClick={() => { setParams({}); setNewClientId(""); }} title="New thread" className="grid size-7 place-items-center rounded-sm text-fg-2 hover:bg-glass hover:text-fg"><Plus size={16} /></button>}>
        <div className="relative mb-2 px-2">
          <Search size={13} className="absolute top-1/2 left-5 -translate-y-1/2 text-fg-2" />
          <Input className="h-8 pl-8 text-[13px]" placeholder="Search threads" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {!shown.length ? <p className="px-3 py-6 text-center text-[13px] text-fg-2">{threads.data?.length ? "No matches" : "Your threads will appear here."}</p> : (
          <ul className="space-y-0.5">
            {shown.map((t) => (
              <li key={t.id} className={cn("group flex items-center rounded-md transition-colors", t.id === threadId ? "bg-glass-hover" : "hover:bg-glass")}>
                <button onClick={() => setParams({ t: t.id })} className="min-w-0 flex-1 px-3 py-2 text-left">
                  <div className="truncate text-[14px]">{t.title}</div>
                  <div className="truncate text-[12px] text-fg-2">{t.clientName ? `${t.clientName} · ` : ""}{relTime(t.lastAt ?? t.createdAt)}</div>
                </button>
                <button onClick={() => remove(t)} aria-label="Delete thread" className="mr-2 text-fg-2 opacity-0 transition group-hover:opacity-100 hover:text-accent-red"><Trash2 size={13} /></button>
              </li>
            ))}
          </ul>
        )}
      </SidePanel>
    </>
  );
}
