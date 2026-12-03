import type { SourceCell } from "@/games/wow-forever/data/spotDecode";

/** `data/reputation/reputationRewards.json`, as `scripts/wow_reputation/rewards_build.py` writes it (Forever game files). */
export interface ReputationRewardsFile {
  source: string;
  clientBuild: string;
  attribution: string;
  ranks: readonly string[];
  columns: readonly string[];
  /** Faction id -> [name, "alliance" | "horde" | null (both sides)]. */
  factions: Readonly<Record<string, readonly [string, string | null]>>;
  /** Classic items asking for a reputation that Forever sells without one (counted, not listed). */
  droppedReputation: number;
  /** `columns` rows. */
  items: readonly (readonly (SourceCell | readonly SourceCell[])[])[];
}
