import type { SourceCell } from "@/games/wow-forever/data/spotDecode";
import type { PlayerFaction } from "@/games/wow-forever/types/worldMap";

type Row = readonly SourceCell[];

/**
 * One faction's ways to earn standing in `reputationRewardSources.json` (Classic data): each side's top
 * quests and creatures, how many each side can use in all, and every instance.
 */
export interface RawFactionEarn {
  quests: readonly Row[];
  questCount: Readonly<Record<PlayerFaction, number>>;
  kills: readonly Row[];
  killCount: Readonly<Record<PlayerFaction, number>>;
  instances: readonly Row[];
}
