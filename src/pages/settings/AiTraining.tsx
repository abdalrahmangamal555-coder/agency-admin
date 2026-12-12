import { useState } from "react";
import { Image as ImageIcon, Lightbulb } from "lucide-react";
import { Card, Segmented } from "../../components/ui";
import { TrainingChat } from "../../components/TrainingChat";

export function AiTraining() {
  const [tab, setTab] = useState<"THUMBNAIL_GLOBAL" | "VIDEO_GLOBAL">("VIDEO_GLOBAL");
  return (
    <Card>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-[17px]">AI Training</h3>
          <p className="mt-0.5 max-w-2xl text-[13px] text-fg-2">
            Paste examples, principles, references and explanations. Everything is saved and compounds over time:
            video knowledge feeds every Ideation reply and the client title/idea tools; thumbnail knowledge feeds every Thumbnail generation.
          </p>
        </div>
        <Segmented value={tab} onChange={setTab} options={[{ value: "VIDEO_GLOBAL", label: "Video & Ideation Training" }, { value: "THUMBNAIL_GLOBAL", label: "Thumbnail Training" }]} />
      </div>
      {tab === "VIDEO_GLOBAL" ? (
        <TrainingChat key="v" scope="VIDEO_GLOBAL"
          placeholder="Paste viral video examples, title formulas, hook principles… (large documents are fine)"
          emptyText="Teach the AI what a great video idea, title and hook look like. Start with your best-performing examples." />
      ) : (
        <TrainingChat key="t" scope="THUMBNAIL_GLOBAL"
          placeholder="Paste thumbnail principles, describe great examples and why they work…"
          emptyText="Teach the AI what makes a thumbnail click: composition, color, text rules, emotion." />
      )}
      <div className="mt-3 flex gap-4 text-[12px] text-fg-2">
        <span className="inline-flex items-center gap-1"><Lightbulb size={12} />Injected into Ideation + client tools</span>
        <span className="inline-flex items-center gap-1"><ImageIcon size={12} />Injected into Thumbnails</span>
      </div>
    </Card>
  );
}
