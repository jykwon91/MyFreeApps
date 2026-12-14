/** One row of the client enchant data, with its columns named. */
export interface ClientEnchant {
  readonly id: number;
  /** The armory's text after "Enchanted: ". */
  readonly name: string;
  /** kind, text: worded like an item's effect lines. */
  readonly effects: readonly (readonly [string, string])[];
  /** Why a sim must refuse the enchant; empty when it may use it. */
  readonly missing: readonly string[];
  readonly notes: readonly string[];
  /** The spells that apply it: enchanting recipes, armor kits, librams... */
  readonly spells: readonly number[];
  /** The inventory types those spells can target, worded as an item's ("Wrist", "Two-Hand", "Shield"). */
  readonly fits: readonly string[];
}
