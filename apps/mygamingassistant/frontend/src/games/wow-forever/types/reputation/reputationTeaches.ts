/** What a recipe item teaches, from the Professions data. */
export interface ReputationTeaches {
  spellId: number;
  name: string;
  /** The item the recipe makes; null for an enchant. */
  itemId: number | null;
}
