import type { FarmDrop } from "@/games/wow-forever/types/farm/farmDrop";

export interface FarmLookup {
  /** The creature drops of a material; null when no creature in the Classic data drops it. */
  drop(itemId: number): FarmDrop | null;
  /** The continent a zone is on, or "" when unknown. */
  continent(zoneId: number): string;
}
