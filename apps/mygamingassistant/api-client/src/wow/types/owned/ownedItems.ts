import type { ItemOwnership } from "./itemOwnership";
import type { OwnedItemsState } from "./ownedItemsState";

/** The one answer to "does the character have this item?" that every WoW page asks. */
export interface OwnedItems {
  state: OwnedItemsState;
  /** The character's full name, "Test Character"; null with nobody selected. */
  character: string | null;
  /** When the bags file was written (ms); null when none was added or its time can't be read. */
  bagsSavedAt: number | null;
  /** True when the bags file is old enough that what it says about consumables can't be trusted. */
  bagsStale: boolean;
  /** False until Blizzard has answered with the worn gear: an unworn item is then not known to be missing. */
  wornKnown: boolean;
  /** By item id, as a string. An item the character doesn't have isn't in it. */
  items: ReadonlyMap<string, ItemOwnership>;
}
