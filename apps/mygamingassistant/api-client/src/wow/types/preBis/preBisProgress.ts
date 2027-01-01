import type { Checklist } from "../checklists/checklist";
import type { PreBisItinerary } from "./preBisItinerary";
import type { PreBisRun } from "./preBisRun";
import type { PreBisSlot } from "./preBisSlot";

/** What the plan looks like once the player's ticks, worn gear and carried items are counted. */
export interface PreBisProgress {
  /** The player's own "I have it" ticks (items, and enchants under `e:<spell>`). */
  have: Checklist;
  /** The dungeon runs and travel order for what isn't done yet. */
  runs: readonly PreBisRun[];
  route: readonly PreBisItinerary[];
  /** The slots, with the ones that are done last; otherwise the character sheet's order. */
  slots: readonly PreBisSlot[];
  /** Slots whose pick is ticked, worn, carried or covered. */
  done: number;
  /** Slots with a pick. */
  withPick: number;
  /** Slots with nothing known. */
  unknown: number;
}
