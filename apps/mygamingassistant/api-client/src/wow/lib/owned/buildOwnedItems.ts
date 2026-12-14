/** Worn gear + the saved Syndicator reading → what the character has, by item id. Pure. */
import { bagsStale } from "./bagsStale";
import { NO_OWNERSHIP } from "./noOwnership";
import { validTime } from "./validTime";
import type { ItemOwnership } from "../../types/owned/itemOwnership";
import type { OwnedInput } from "../../types/owned/ownedInput";
import type { OwnedItems } from "../../types/owned/ownedItems";

export function buildOwnedItems({ character, sameClass, worn, bags: saved, now }: OwnedInput): OwnedItems {
  const none = { character, bagsSavedAt: null, bagsStale: false, wornKnown: false, items: new Map<string, ItemOwnership>() };
  if (character === null) return { ...none, state: "no-character" };
  if (!sameClass) return { ...none, state: "other-class" };
  // A reading whose time can't be read can't be judged old or new: it is not trusted at all.
  const bags = saved && validTime(saved.savedAt) ? saved : null;
  const items = new Map<string, ItemOwnership>();
  if (bags) {
    for (const [id, entry] of Object.entries(bags.items)) {
      items.set(id, { ...NO_OWNERSHIP, bags: entry.bags, bank: entry.bank, mail: entry.mail, auctions: entry.auctions });
    }
  }
  for (const id of worn ?? []) items.set(String(id), { ...(items.get(String(id)) ?? NO_OWNERSHIP), equipped: true });
  const savedAt = bags ? bags.savedAt : null;
  return {
    state: bags ? "ready" : "no-bags",
    character,
    bagsSavedAt: savedAt,
    bagsStale: savedAt !== null && bagsStale(savedAt, now),
    wornKnown: worn !== null,
    items,
  };
}
