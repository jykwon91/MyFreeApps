import type { CharacterItem } from "../character/characterItem";
import type { ClientItem } from "../clientItem";

export interface WornPiece {
  slot: string;
  /** Null = the slot is empty. */
  worn: CharacterItem | null;
  /** Null when the item list doesn't have it. */
  item: ClientItem | null;
  /** Null when it can't be scored; 0 for an empty slot. */
  score: number | null;
}
