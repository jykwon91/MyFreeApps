import type { TierZeroPiece } from "@/games/wow-forever/types/dungeonQuestsAddon/tierZeroPiece";

/** A class's Dungeon Set 1, from `tierZeroSets.json`. */
export interface TierZeroSet {
  /** The class as `UnitClass` names it, lowercased. */
  class: string;
  name: string;
  /** The Dungeon Set 2 name that replaces it. */
  upgradeName: string;
  pieces: readonly TierZeroPiece[];
}
