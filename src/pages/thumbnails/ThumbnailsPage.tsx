import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Image as ImageIcon, Plus, Search, Trash2 } from "lucide-react";
import { ChatInput } from "../../components/chat/ChatInput";
import { MessageBubble, MessageList, Typing } from "../../components/chat/Messages";
import { SidePanel } from "../../components/SidePanel";
import { NotConfigured } from "../../components/NotConfigured";
import { Input, Select } from "../../components/ui";
import { ApiError, api } from "../../lib/api";
import { useApi } from "../../lib/useApi";
import { refreshIntegrations, useIntegrations } from "../../lib/integrations";
import { usePersistentBool } from "../../lib/theme";
import { relTime } from "../../lib/format";
import { cn } from "../../lib/cn";
import type { Client } from "../clients/types";
import { ImageBubble, type ThumbMsg } from "./ImageBubble";
import { OverlayEditor } from "./OverlayEditor";

interface Session { id: string; title: string; clientId: string | null; clientName: string | null; createdAt: string; lastAt: string | null; preview: string | null }

export default function ThumbnailsPage() {
  const [params, setParams] = useSearchParams();
  const sessionId = params.get("s");
  const [panelOpen, setPanelOpen] = usePersistentBool("thumb-panel", true);
  const [q, setQ] = useState("");
  const sessions = useApi<Session[]>("/thumbnails/sessions");
  const clients = useApi<Client[]>("/clients");
  const integrations = useIntegrations();
  const [messages, setMessages] = useState<ThumbMsg[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [claudeMissing, setClaudeMissing] = useState(false);
  const [clientId, setClientId] = useState(() => localStorage.getItem("thumb-client") ?? "");
  const [overlay, setOverlay] = useState<ThumbMsg | null>(null);

  const current = sessions.data?.find((s) => s.id === sessionId) ?? null;
  const activeClient = current ? current.clientId ?? "" : clientId;

  useEffect(() => {
    setError(null);
    if (!sessionId) return setMessages([]);
    api<{ messages: ThumbMsg[] }>(`/thumbnails/sessions/${sessionId}`).then((r) => setMessages(r.messages)).catch(() => setMessages([]));
  }, [sessionId]);

  const grouped = useMemo(() => {
    const list = (sessions.data ?? []).filter((s) => !q || `${s.title} ${s.clientName ?? ""}`.toLowerCase().includes(q.toLowerCase()));
    const map = new Map<string, Session[]>();
    for (const s of list) map.set(s.clientName ?? "No client", [...(map.get(s.clientName ?? "No client") ?? []), s]);
    return [...map.entries()];
  }, [sessions.data, q]);

  const updateMsg = useCallback((m: ThumbMsg) => {
    setMessages((all) => all.map((x) => (x.id === m.id ? m : x)));
    if (m.imageUrl) sessions.reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function send(content: string) {
    setError(null);
    const tmp: ThumbMsg = { id: `tmp-${Date.now()}`, role: "user", content, imageUrl: null, rating: null, genPrompt: null, genStatus: null, genError: null, variantGroup: null, timestamp: "" };
    setMessages((m) => [...m, tmp]);
    setSending(true);
    try {
      const r = await api<{ session: Session; messages: ThumbMsg[] }>("/thumbnails/chat", { body: { sessionId, clientId: activeClient || undefined, content } });
      setMessages(r.messages);
      if (!sessionId) setParams({ s: r.session.id });
      sessions.reload();
    } catch (e) {
      setMessages((m) => m.filter((x) => x.id !== tmp.id));
      if (e instanceof ApiError && e.notConfigured) { setClaudeMissing(true); refreshIntegrations(); }
      else setError((e as Error).message);
    } finally { setSending(false); }
  }

  async function action(kind: "regenerate" | "variations" | "overlay", m: ThumbMsg) {
    if (kind === "overlay") return setOverlay(m);
    try {
      const r = await api<{ messages: ThumbMsg[] }>(`/thumbnails/messages/${m.id}/${kind}`, { body: {} });
      setMessages(r.messages);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function pickClient(id: string) {
    localStorage.setItem("thumb-client", id);
    setClientId(id);
    if (current) { await api(`/thumbnails/sessions/${current.id}`, { method: "PATCH", body: { clientId: id || null } }); sessions.reload(); }
  }

  // Render: consecutive images from one "Try 3 variations" request become a carousel.
  const blocks: Array<ThumbMsg | ThumbMsg[]> = [];
  for (const m of messages) {
    const last = blocks[blocks.length - 1];
    if (m.variantGroup && Array.isArray(last) && last[0].variantGroup === m.variantGroup) last.push(m);
    else blocks.push(m.variantGroup ? [m] : m);
  }

  const missingClaude = claudeMissing || (integrations && !integrations.claude.configured);
  const missingHiggs = integrations && !integrations.higgsfield.configured;

  return (
    <>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex h-14 shrink-0 items-center gap-3 px-6 pr-16">
          <h2 className="min-w-0 flex-1 truncate text-[15px]">{current?.title ?? "New thumbnail session"}</h2>
          <Select aria-label="Client" className="h-8 w-52 rounded-full text-[13px]" value={activeClient} onChange={(e) => pickClient(e.target.value)}>
            <option value="">Select client…</option>
            {(clients.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </div>

        {!messages.length && !sending ? (
          <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
            <div className="glass mb-4 grid size-14 place-items-center rounded-card text-accent-blue"><ImageIcon size={24} /></div>
            <h1 className="text-[28px]">Thumbnail studio</h1>
            <p className="mt-1 max-w-md text-[15px] text-fg-2">Describe a thumbnail or paste a video topic. I'll explain the creative direction and generate it in 16:9 4K.</p>
          </div>
        ) : (
          <MessageList deps={[messages.length, sending]}>
            {blocks.map((b) => Array.isArray(b) ? (
              <div key={b[0].id} className="pl-10">
                <p className="mb-2 text-[12px] font-medium text-fg-2">Variations</p>
                <div className="flex gap-3 overflow-x-auto pb-2">{b.map((m) => <ImageBubble key={m.id} m={m} small onChange={updateMsg} onAction={action} />)}</div>
              </div>
            ) : b.genStatus ? (
              <div key={b.id} className="pl-10"><ImageBubble m={b} onChange={updateMsg} onAction={action} /></div>
            ) : (
              <MessageBubble key={b.id} m={b} footer={b.role === "assistant" && b.genPrompt && missingHiggs ? <div className="mt-3"><NotConfigured integration="higgsfield" compact /></div> : null} />
            ))}
            {sending && <Typing label="Working out the creative direction…" />}
            {error && <p className="text-[13px] text-accent-red">{error}</p>}
          </MessageList>
        )}

        <div className="mx-auto w-full max-w-3xl space-y-2 px-6 pb-6">
          {missingClaude && <NotConfigured integration="claude" compact />}
          {!missingClaude && missingHiggs && !messages.length && <NotConfigured integration="higgsfield" />}
          <ChatInput onSend={send} disabled={sending || !!missingClaude} placeholder="Describe a thumbnail or paste a video topic..." />
          <p className="text-center text-[11px] text-fg-2">Try: “make the background darker”, “try it without text”, “now a blue palette version”</p>
        </div>
      </div>

      <SidePanel open={panelOpen} onToggle={() => setPanelOpen(!panelOpen)} title="Sessions"
        actions={<button onClick={() => setParams({})} title="New session" className="grid size-7 place-items-center rounded-sm text-fg-2 hover:bg-glass hover:text-fg"><Plus size={16} /></button>}>
        <div className="relative mb-2 px-2">
          <Search size={13} className="absolute top-1/2 left-5 -translate-y-1/2 text-fg-2" />
          <Input className="h-8 pl-8 text-[13px]" placeholder="Search sessions" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {!grouped.length ? <p className="px-3 py-6 text-center text-[13px] text-fg-2">{sessions.data?.length ? "No matches" : "Sessions appear here, grouped by client."}</p> : grouped.map(([client, list]) => (
          <div key={client} className="mb-3">
            <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wide text-fg-2">{client}</p>
            <ul className="space-y-0.5">
              {list.map((s) => (
                <li key={s.id} className={cn("group flex items-center gap-2 rounded-md pl-2 transition-colors", s.id === sessionId ? "bg-glass-hover" : "hover:bg-glass")}>
                  {s.preview ? <img src={s.preview} alt="" className="h-8 w-14 shrink-0 rounded-[6px] object-cover" /> : <div className="h-8 w-14 shrink-0 rounded-[6px] bg-glass" />}
                  <button onClick={() => setParams({ s: s.id })} className="min-w-0 flex-1 py-2 text-left">
                    <div className="truncate text-[13px]">{s.title}</div>
                    <div className="text-[11px] text-fg-2">{relTime(s.lastAt ?? s.createdAt)}</div>
                  </button>
                  <button aria-label="Delete session" className="mr-2 text-fg-2 opacity-0 transition group-hover:opacity-100 hover:text-accent-red"
                    onClick={async () => { await api(`/thumbnails/sessions/${s.id}`, { method: "DELETE" }); if (s.id === sessionId) setParams({}); sessions.reload(); }}><Trash2 size={13} /></button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </SidePanel>

      {overlay?.imageUrl && (
        <OverlayEditor open src={overlay.imageUrl} onClose={() => setOverlay(null)}
          onSave={async (dataUrl, text) => { const r = await api<{ messages: ThumbMsg[] }>(`/thumbnails/messages/${overlay.id}/overlay`, { body: { dataUrl, text } }); setMessages(r.messages); }} />
      )}
    </>
  );
}
