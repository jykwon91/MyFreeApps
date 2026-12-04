import LegacyChallenges from "@/games/wow-forever/components/legacy/LegacyChallenges";
import LegacyPlanner from "@/games/wow-forever/components/legacy/LegacyPlanner";
import LegacyRewards from "@/games/wow-forever/components/legacy/LegacyRewards";
import LegacySummary from "@/games/wow-forever/components/legacy/LegacySummary";
import { LEGACY_CHECKLIST_STORAGE_KEY } from "@mygamingassistant/api-client/wow/data/legacy/legacyConfig";
import { useChecklist } from "@mygamingassistant/api-client/wow/hooks/useChecklist";
import { useLegacyPlan } from "@mygamingassistant/api-client/wow/hooks/useLegacyPlan";
import { earnedPoints } from "@mygamingassistant/api-client/wow/lib/legacy/legacyChallengeCounts";
import { totalSpent } from "@mygamingassistant/api-client/wow/lib/legacy/legacyRules";
import type { LegacyData } from "@mygamingassistant/api-client/wow/types/legacy/legacyData";

/** The loaded page: summary, planner, challenges and rank rewards. */
export default function LegacyPlannerView({ data }: { data: LegacyData }) {
  const planState = useLegacyPlan(data);
  const { checked, toggle, reset } = useChecklist(data.challengeIds, LEGACY_CHECKLIST_STORAGE_KEY);
  return (
    <>
      <LegacySummary
        cap={data.cap}
        spent={totalSpent(planState.plan)}
        earned={earnedPoints(data.categories, checked)}
        pointIcon={data.pointIcon}
        firstRewardRank={data.rewards[0]?.rank ?? null}
      />
      <LegacyPlanner data={data} planState={planState} />
      <LegacyChallenges
        categories={data.categories}
        checked={checked}
        total={data.challengeIds.length}
        onToggle={toggle}
        onClear={reset}
      />
      <LegacyRewards rewards={data.rewards} rankMax={data.rankMax} />
    </>
  );
}
