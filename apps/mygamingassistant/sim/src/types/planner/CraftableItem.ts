export interface CraftableItem {
  readonly itemId: number;
  readonly name: string;
  readonly bindsOnPickup: boolean;
  /** Slugs of the members who know the recipe. */
  readonly crafters: readonly string[];
}
