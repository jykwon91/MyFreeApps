import type { ItemQuality, ItemSlot } from "../../data/itemSlots";

/** A reputation reward outside the gear list (consumable, signpost, tabard...): what its tooltip says. */
export interface OtherItem {
  name: string;
  quality: ItemQuality;
  /** The client's bind type; null when it doesn't bind. */
  bind: number | null;
  slot: ItemSlot | null;
  armor: number | null;
  requiredLevel: number;
  faction: string;
  rank: string;
  /** `[profession, rank]` it takes to use; null when it takes none. */
  skill: readonly [string, number] | null;
  /** What a vendor asks, in copper; null when the files give no price. */
  buyPrice: number | null;
  /** "Use: ...", "Equip: ..." lines in the client's wording. */
  effects: readonly string[];
  /** Effects the files don't describe in full, so they aren't listed. */
  hiddenEffects: number;
  /** The item's flavor text. */
  description: string | null;
}
