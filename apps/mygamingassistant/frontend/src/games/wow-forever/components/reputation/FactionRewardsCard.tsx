import { useState } from "react";
import FactionEarnPanel from "@/games/wow-forever/components/reputation/FactionEarnPanel";
import ReputationRewardRow from "@/games/wow-forever/components/reputation/ReputationRewardRow";
import { DETAIL_CHIP } from "@/games/wow-forever/components/food/detail/detailStyles";
import { FACTION_NAME } from "@mygamingassistant/api-client/wow/data/factionNames";
import { REPUTATION_REWARDS_SHOWN } from "@mygamingassistant/api-client/wow/data/reputation/reputationConfig";
import type { FactionRewards } from "@mygamingassistant/api-client/wow/types/reputation/factionRewards";
import { FACTION, type PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";

interface FactionRewardsCardProps {
  group: FactionRewards;
  faction: PlayerFaction;
}

/** One faction: its name and side, how to earn it, and its rewards (the first few, the rest behind Show N more). */
export default function FactionRewardsCard({ group, faction }: FactionRewardsCardProps) {
  const [expanded, setExpanded] = useState(false);
  const { rewards } = group;
  const shown = expanded ? rewards : rewards.slice(0, REPUTATION_REWARDS_SHOWN);
  const hidden = rewards.length - shown.length;
  return (
    <li className="space-y-3 rounded-xl border bg-card p-3 sm:p-4" data-testid="reputation-faction" data-faction-id={group.faction.id}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold">{group.faction.name}</h2>
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          {group.faction.side !== FACTION.neutral ? <span className={DETAIL_CHIP}>{FACTION_NAME[group.faction.side]}</span> : null}
          <span>
            {rewards.length} {rewards.length === 1 ? "reward" : "rewards"}
          </span>
        </p>
      </div>
      <FactionEarnPanel earn={group.earn} faction={faction} />
      <ul className="space-y-3">
        {shown.map((entry) => (
          <ReputationRewardRow key={entry.reward.id} entry={entry} faction={faction} />
        ))}
      </ul>
      {hidden > 0 ? (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="min-h-[44px] w-full rounded-lg border text-sm hover:bg-muted/40"
        >
          Show {hidden} more
        </button>
      ) : null}
    </li>
  );
}
