import type { PlacedChoice } from "@/games/wow-forever/types/builds/placedChoice";

/** A slot's choices with where each one comes from. */
export interface PlacedSlot {
  slotLabel: string;
  wanted: number;
  choices: readonly PlacedChoice[];
}
