/** Worn gear + the saved Syndicator reading → what the character has, by item id. Pure. */
import { NO_OWNERSHIP } from "./noOwnership";
import type { AdvisorBags } from "../../types/advisor/advisorBags";
import type { ItemOwnership } from "../../types/owned/itemOwnership";
import type { OwnedItems } from "../../types/owned/ownedItems";

interface OwnedInput {
  /** "Jason Kwon"; null with nobody selected. */
  character: string | null;
  /** False when the page plans for a class other than the selected character's. */
  sameClass: boolean;
  /** Item ids worn now; empty until Blizzard answers. */
  worn: readonly number[];
  /** The character's saved reading, or null when none was added. */
  bags: AdvisorBags | null;
}

export function buildOwnedItems({ character, sameClass, worn, bags }: OwnedInput): OwnedItems {
  if (character === null) return { state: "no-character", character, bagsSavedAt: null, items: new Map() };
  if (!sameClass) return { state: "other-class", character, bagsSavedAt: null, items: new Map() };
  const items = new Map<string, ItemOwnership>();
  if (bags) {
    for (const [id, entry] of Object.entries(bags.items)) {
      items.set(id, { ...NO_OWNERSHIP, bags: entry.bags, bank: entry.bank, mail: entry.mail, auctions: entry.auctions });
    }
  }
  for (const id of worn) items.set(String(id), { ...(items.get(String(id)) ?? NO_OWNERSHIP), equipped: true });
  return { state: bags ? "ready" : "no-bags", character, bagsSavedAt: bags ? bags.savedAt : null, items };
}
