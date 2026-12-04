import type { Rare } from "../rares/rare";
import type { RareSpawn } from "../rares/rareSpawn";

/** A rare that fits the level, with the spot its card row shows. */
export interface AskRankedRare {
  rare: Rare;
  spawn: RareSpawn;
  /** It spawns in the zone the player is in or named. */
  inZone: boolean;
}
