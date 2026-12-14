import type { CraftingRecipe } from './CraftingRecipe';

export interface GameData {
  readonly recipes: readonly CraftingRecipe[];
  /** Blizzard's recipe ability id to the recipe's spell. */
  readonly spellByAbilityId: ReadonlyMap<number, number>;
  /** By item id: the profession skill needed to equip it. */
  readonly requires: Readonly<Record<string, readonly [string, number]>>;
  /** By item id: the only side that can use it. */
  readonly side: Readonly<Record<string, 'alliance' | 'horde'>>;
}
