import type { ItemOwnership } from "./itemOwnership";
import type { OwnedItemsState } from "./ownedItemsState";

/** The one answer to "does the character have this item?" that every WoW page asks. */
export interface OwnedItems {
  state: OwnedItemsState;
  /** The character's full name, "Jason Kwon"; null with nobody selected. */
  character: string | null;
  /** When the bags file was written (ms); null when none was added. */
  bagsSavedAt: number | null;
  /** By item id, as a string. An item the character doesn't have isn't in it. */
  items: ReadonlyMap<string, ItemOwnership>;
}
