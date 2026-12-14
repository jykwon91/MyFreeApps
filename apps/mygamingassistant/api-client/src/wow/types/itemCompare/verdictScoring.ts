import type { ClientItem } from "../clientItem";
import type { GearItemFacts } from "../gearItemFacts";
import type { ItemScorer } from "./itemScorer";

/** How the saved character's verdicts are scored, and who for ("Fire Mage"; "Mage" below 60). */
export interface VerdictScoring {
  score: ItemScorer;
  label: string;
  leveling: boolean;
  /** True when the item has an unlisted number the score would count. */
  misses: (item: ClientItem) => boolean;
  /** The profession skill the item needs to be equipped, or null. */
  requiresOf: (itemId: number) => GearItemFacts["requires"];
}
