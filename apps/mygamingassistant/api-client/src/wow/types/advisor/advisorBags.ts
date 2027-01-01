import type { InventoryEntry } from "./inventoryEntry";

/** What the player's Syndicator file says they own. Kept on this device only. */
export interface AdvisorBags {
  /** "Test Character": the character the file's entry is for. */
  character: string;
  /** The file's last-modified time (ms): the game writes it at log out or reload. */
  savedAt: number;
  items: Record<string, InventoryEntry>;
}
