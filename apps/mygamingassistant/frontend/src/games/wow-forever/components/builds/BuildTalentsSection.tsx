import LoadErrorRetry from "@/components/game/LoadErrorRetry";
import NoTalentBuild from "@/games/wow-forever/components/builds/NoTalentBuild";
import TalentPlanSkeleton from "@/games/wow-forever/components/builds/TalentPlanSkeleton";
import TalentPlanView from "@/games/wow-forever/components/builds/TalentPlanView";
import { BUILDS_COPY } from "@mygamingassistant/api-client/wow/data/builds/buildsCopy";
import type { WowClassId } from "@mygamingassistant/api-client/wow/data/classes";
import { useBuildTalents } from "@mygamingassistant/api-client/wow/hooks/useBuildTalents";
import type { PlaystyleId } from "@mygamingassistant/api-client/wow/types/builds/playstyleId";

interface BuildTalentsSectionProps {
  classId: WowClassId;
  playstyle: PlaystyleId;
  level: number | null;
}

/** The talents that go with the playstyle. */
export default function BuildTalentsSection({ classId, playstyle, level }: BuildTalentsSectionProps) {
  const state = useBuildTalents(classId, playstyle);

  function body() {
    if (state.status === "none") return <NoTalentBuild classId={classId} playstyle={playstyle} />;
    if (state.status === "loading") return <TalentPlanSkeleton />;
    if (state.status === "error") return <LoadErrorRetry message={BUILDS_COPY.talentsLoadError} onRetry={state.retry} retrying={state.retrying} />;
    return <TalentPlanView classId={classId} preset={state.preset} plan={state.plan} level={level} />;
  }

  return (
    <section aria-labelledby="build-talents" className="space-y-3">
      <h2 id="build-talents" className="text-lg font-semibold">
        {BUILDS_COPY.talentsHeading}
      </h2>
      {body()}
    </section>
  );
}
