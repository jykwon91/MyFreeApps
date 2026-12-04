import { useMemo } from "react";
import LoadErrorRetry from "@/components/game/LoadErrorRetry";
import NoTalentBuild from "@/games/wow-forever/components/builds/NoTalentBuild";
import TalentPlanSkeleton from "@/games/wow-forever/components/builds/TalentPlanSkeleton";
import TalentPlanView from "@/games/wow-forever/components/builds/TalentPlanView";
import { WARLOCK_TALENT_BUILDS } from "@mygamingassistant/api-client/wow/data/builds/warlockTalentBuilds";
import type { WowClassId } from "@mygamingassistant/api-client/wow/data/classes";
import { useTalentClass } from "@mygamingassistant/api-client/wow/hooks/useTalentClass";
import { talentPlan } from "@mygamingassistant/api-client/wow/lib/builds/talentPlan";
import type { PlaystyleId } from "@mygamingassistant/api-client/wow/types/builds/playstyleId";

interface BuildTalentsSectionProps {
  classId: WowClassId;
  playstyle: PlaystyleId;
  level: number | null;
}

/** The talents that go with the playstyle. */
export default function BuildTalentsSection({ classId, playstyle, level }: BuildTalentsSectionProps) {
  const preset = WARLOCK_TALENT_BUILDS.find((b) => b.classId === classId && b.playstyleId === playstyle);
  const state = useTalentClass(classId);
  const plan = useMemo(() => (preset && state.status === "ready" ? talentPlan(preset, state.data.trees) : null), [preset, state]);

  function body() {
    if (!preset) return <NoTalentBuild classId={classId} playstyle={playstyle} />;
    if (state.status === "loading") return <TalentPlanSkeleton />;
    if (state.status === "error") return <LoadErrorRetry message="Couldn't load the talents." onRetry={state.retry} retrying={state.retrying} />;
    if (!plan) return <NoTalentBuild classId={classId} playstyle={playstyle} />;
    return <TalentPlanView classId={classId} preset={preset} plan={plan} level={level} />;
  }

  return (
    <section aria-labelledby="build-talents" className="space-y-3">
      <h2 id="build-talents" className="text-lg font-semibold">
        Talents
      </h2>
      {body()}
    </section>
  );
}
