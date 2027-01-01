import type { GearRanking } from "./gearRanking";

export interface GearPageRanking {
  /** Null until the item data is ready, and with no level. */
  ranking: GearRanking | null;
  /** The level the table is for: the player's while leveling, 60 for the pre-raid table; null with none. */
  level: number | null;
  /** The "While leveling" table rather than the pre-raid one. */
  leveling: boolean;
}
