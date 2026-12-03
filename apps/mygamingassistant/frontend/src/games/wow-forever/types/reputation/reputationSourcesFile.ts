import type { SourceCell } from "@/games/wow-forever/data/spotDecode";
import type { RawFactionEarn } from "@/games/wow-forever/types/reputation/rawFactionEarn";

type Row = readonly SourceCell[];

/** `data/reputation/classic/reputationRewardSources.json` (cmangos classic-db, GPL-3.0). */
export interface ReputationSourcesFile {
  zones: Readonly<Record<string, string>>;
  territory: Readonly<Record<string, string>>;
  /** Classic reputation items the Forever client doesn't have — the rewards file's columns. */
  items: readonly (readonly (SourceCell | readonly SourceCell[])[])[];
  /** Item id -> vendor rows (`vendorColumns`). */
  vendors: Readonly<Record<string, readonly Row[]>>;
  /** Item id -> [questId, title, level, side] rows. */
  quests: Readonly<Record<string, readonly Row[]>>;
  /** Faction id -> how to earn it. */
  earn: Readonly<Record<string, RawFactionEarn>>;
}
