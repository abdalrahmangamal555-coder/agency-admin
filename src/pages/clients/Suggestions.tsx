import { useEffect, useState } from "react";
import { ChevronDown, GraduationCap, Lightbulb, RefreshCw, Type } from "lucide-react";
import { Button, Card } from "../../components/ui";
import { NotConfigured } from "../../components/NotConfigured";
import { TrainingChat } from "../../components/TrainingChat";
import { ApiError, api } from "../../lib/api";
import { useIntegrations } from "../../lib/integrations";
import { compact, relTime } from "../../lib/format";
import { cn } from "../../lib/cn";

interface TitlesPayload { videos: Array<{ originalTitle: string; videoId: string | null; views: number | null; alternatives: Array<{ title: string; why: string }> }>; generatedAt: string; source: string }
interface IdeasPayload { ideas: Array<{ title: string; hook: string; angle: string; why: string }>; generatedAt: string; source: string }
type Saved = { TITLES: TitlesPayload | null; IDEAS: IdeasPayload | null };

export function ClientSuggestions({ clientId }: { clientId: string }) {
  const [saved, setSaved] = useState<Saved | null>(null);
  useEffect(() => { api<Saved>(`/clients/${clientId}/suggestions`).then(setSaved).catch(() => setSaved({ TITLES: null, IDEAS: null })); }, [clientId]);
  return (
    <>
      <SuggestionCard kind="TITLES" clientId={clientId} data={saved?.TITLES ?? null} onData={(d) => setSaved((s) => ({ ...(s as Saved), TITLES: d as TitlesPayload }))} />
      <SuggestionCard kind="IDEAS" clientId={clientId} data={saved?.IDEAS ?? null} onData={(d) => setSaved((s) => ({ ...(s as Saved), IDEAS: d as IdeasPayload }))} />
    </>
  );
}

function SuggestionCard({ kind, clientId, data, onData }: { kind: "TITLES" | "IDEAS"; clientId: string; data: TitlesPayload | IdeasPayload | null; onData: (d: unknown) => void }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notConfigured, setNotConfigured] = useState(false);
  const [trainOpen, setTrainOpen] = useState(false);
  const integrations = useIntegrations();
  const missing = notConfigured || (integrations && !integrations.claude.configured);
  const isTitles = kind === "TITLES";

  async function generate() {
    setLoading(true);
    setError(null);
    try { onData(await api(`/clients/${clientId}/suggestions/${kind.toLowerCase()}`, { body: {} })); }
    catch (e) { if (e instanceof ApiError && e.notConfigured) setNotConfigured(true); else setError((e as Error).message); }
    finally { setLoading(false); }
  }

  return (
    <Card
      title={<span className="inline-flex items-center gap-2">{isTitles ? <Type size={16} className="text-accent-blue" /> : <Lightbulb size={16} className="text-accent-orange" />}{isTitles ? "Suggested Titles" : "Suggested Ideas"}</span>}
      action={<div className="flex items-center gap-3">
        {data && <span className="text-[12px] text-fg-2">Generated {relTime(data.generatedAt)}</span>}
        <Button size="sm" variant={data ? "secondary" : "primary"} loading={loading} disabled={!!missing} onClick={generate}><RefreshCw size={13} />{data ? "Regenerate" : "Generate"}</Button>
      </div>}>
      <p className="-mt-2 mb-4 text-[12px] text-fg-2">
        {isTitles ? "3 alternatives for each of the last 5 long-form uploads (4 min+)." : "Fresh long-form ideas tailored to this client."} Uses global video training + this client's own training.
      </p>

      {loading && <div className="space-y-2 py-2">{[90, 70, 80].map((w) => <div key={w} className="h-3 animate-pulse rounded-full bg-glass-hover" style={{ width: `${w}%` }} />)}</div>}
      {!loading && missing && !data && <NotConfigured integration="claude" />}
      {!loading && !missing && !data && <p className="text-[14px] text-fg-2">Nothing generated yet. Click Generate.</p>}
      {error && <p className="text-[13px] text-accent-red">{error}</p>}

      {!loading && data && isTitles && (
        <div className="space-y-4">
          {(data as TitlesPayload).videos?.map((v, i) => (
            <div key={i} className="rounded-md bg-glass p-3.5">
              <div className="mb-2 flex items-baseline justify-between gap-3">
                <div className="text-[13px] text-fg-2">Original: <span className="text-fg">{v.originalTitle}</span></div>
                {v.views != null && <span className="shrink-0 text-[12px] text-fg-2">{compact(v.views)} views</span>}
              </div>
              <ol className="space-y-1.5">
                {v.alternatives?.map((a, j) => (
                  <li key={j} className="flex gap-2.5">
                    <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-accent-blue/15 text-[11px] font-semibold text-accent-blue">{j + 1}</span>
                    <div><div className="text-[15px] font-medium">{a.title}</div><div className="text-[12px] text-fg-2">{a.why}</div></div>
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </div>
      )}
      {!loading && data && !isTitles && (
        <ul className="grid gap-3 md:grid-cols-2">
          {(data as IdeasPayload).ideas?.map((idea, i) => (
            <li key={i} className="rounded-md bg-glass p-3.5">
              <div className="text-[15px] font-semibold">{idea.title}</div>
              <p className="mt-1 text-[13px]"><span className="text-fg-2">Hook: </span>{idea.hook}</p>
              <p className="mt-1 text-[13px] text-fg-2">{idea.angle}</p>
              <p className="mt-1.5 text-[12px] text-accent-green">{idea.why}</p>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-4 border-t-[0.5px] border-line pt-3">
        <button onClick={() => setTrainOpen(!trainOpen)} className="flex w-full items-center gap-2 text-left text-[13px] font-medium text-fg-2 hover:text-fg">
          <GraduationCap size={15} />Train on this client's taste — critique results, paste {isTitles ? "titles" : "ideas"} they love
          <ChevronDown size={14} className={cn("ml-auto transition-transform", trainOpen && "rotate-180")} />
        </button>
        {trainOpen && (
          <div className="mt-3 page-in">
            <TrainingChat scope={isTitles ? "CLIENT_TITLES" : "CLIENT_IDEAS"} clientId={clientId} height="h-[420px]" compactMode
              placeholder={isTitles ? "e.g. “Too clickbaity. They prefer calm, specific titles like: …”" : "e.g. “More behind-the-scenes business ideas, fewer listicles. Loved: …”"}
              emptyText={`Feedback here is remembered for this client only and shapes every future ${isTitles ? "title" : "idea"} suggestion.`} />
          </div>
        )}
      </div>
    </Card>
  );
}
