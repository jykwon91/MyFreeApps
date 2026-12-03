import { useMemo } from "react";
import FactionRewardsCard from "@/games/wow-forever/components/reputation/FactionRewardsCard";
import ReputationFiltersBar from "@/games/wow-forever/components/reputation/ReputationFiltersBar";
import EmptyStateNote from "@/games/wow-forever/components/shared/EmptyStateNote";
import { REPUTATION_TEXT } from "@/games/wow-forever/data/reputation/reputationConfig";
import type { StatValues } from "@/games/wow-forever/data/statKeys";
import { usePlayerSettings } from "@/games/wow-forever/hooks/usePlayerSettings";
import { useReputationFilters } from "@/games/wow-forever/hooks/useReputationFilters";
import { useReputationProfessions } from "@/games/wow-forever/hooks/useReputationProfessions";
import { classItemScore } from "@/games/wow-forever/lib/reputation/classItemScore";
import { buildReputationView } from "@/games/wow-forever/lib/reputation/buildReputationView";
import type { ClientItemList } from "@/games/wow-forever/types/clientItemList";
import type { ReputationData } from "@/games/wow-forever/types/reputation/reputationData";
import type { RewardViewer } from "@/games/wow-forever/types/reputation/rewardViewer";

interface ReputationRewardsListProps {
  data: ReputationData;
  items: ClientItemList;
  equipStats: ReadonlyMap<number, StatValues>;
}

/** The filters, then one card per faction with the rewards that pass them. */
export default function ReputationRewardsList({ data, items, equipStats }: ReputationRewardsListProps) {
  const [player, updatePlayer] = usePlayerSettings();
  const [professions, setProfessions] = useReputationProfessions();
  const { filters, update } = useReputationFilters();
  const viewer: RewardViewer = useMemo(
    () => ({ classId: player.classId, faction: player.faction, professions }),
    [player.classId, player.faction, professions],
  );
  const view = useMemo(
    () => buildReputationView(data, items, viewer, filters, classItemScore(viewer.classId, items.clientBuild, equipStats)),
    [data, items, equipStats, viewer, filters],
  );

  return (
    <div className="space-y-4">
      <ReputationFiltersBar
        viewer={viewer}
        onClassChange={(classId) => updatePlayer({ classId })}
        onFactionChange={(faction) => updatePlayer({ faction })}
        onProfessionsChange={setProfessions}
        filters={filters}
        onChange={update}
        factions={view.factions}
        tagCounts={view.tagCounts}
      />
      <p className="text-sm text-muted-foreground" data-testid="reputation-count">
        {view.shown} {view.shown === 1 ? "reward" : "rewards"}
        {view.otherSide > 0 ? ` · ${REPUTATION_TEXT.otherSide(view.otherSide)}` : null}
      </p>
      {view.groups.length === 0 ? <EmptyStateNote message={REPUTATION_TEXT.empty} /> : null}
      <ul className="space-y-4">
        {view.groups.map((group) => (
          <FactionRewardsCard key={group.faction.id} group={group} faction={viewer.faction} />
        ))}
      </ul>
    </div>
  );
}
