import type { PassedOver } from "@/games/wow-forever/types/builds/passedOver";
import type { PlacedChoice } from "@/games/wow-forever/types/builds/placedChoice";

/** One item on the shopping list. */
export interface PlacedPick extends PlacedChoice {
  slotLabel: string;
  /** The best item ranked above this one that you can't go and get; null when there's none left to mention. */
  passedOver: PassedOver | null;
}
