import type { PlacedChoice } from "./placedChoice";

/** A slot's choices with where each one comes from. */
export interface PlacedSlot {
  slotLabel: string;
  wanted: number;
  choices: readonly PlacedChoice[];
}
