import type { RankedGearItem } from "@/games/wow-forever/types/rankedGearItem";

/** A slot's ranked items, best first, and how many of them you wear. */
export interface SlotChoices {
  slotLabel: string;
  wanted: number;
  items: readonly RankedGearItem[];
}
