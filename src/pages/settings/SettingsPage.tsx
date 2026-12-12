import { useSearchParams } from "react-router-dom";
import { PageHeader } from "../../components/PageHeader";
import { Segmented } from "../../components/ui";
import { Integrations } from "./Integrations";
import { TeamAccess } from "./TeamAccess";
import { AiTraining } from "./AiTraining";

type Tab = "training" | "integrations" | "team";

export default function SettingsPage() {
  const [params, setParams] = useSearchParams();
  const tab = (params.get("tab") as Tab) || (params.get("guide") ? "integrations" : "training");
  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <PageHeader title="Settings" description="AI training, integrations and team access." />
        <Segmented<Tab> value={tab} onChange={(t) => setParams({ tab: t })}
          options={[{ value: "training", label: "AI Training" }, { value: "integrations", label: "Integrations" }, { value: "team", label: "Team access" }]} />
      </div>
      {tab === "training" && <AiTraining />}
      {tab === "integrations" && <Integrations />}
      {tab === "team" && <TeamAccess />}
    </>
  );
}
