/** A craft that wasn't compared, with what it takes to show it as a link. */
export interface SimNotComparedCraft {
  name: string;
  /** Null for an enchant. */
  itemId: number | null;
  /** Null for an enchant, or when the item level is unknown. */
  itemLevel: number | null;
  /** The crafting-file spell id. */
  spell: number;
  professionId: number;
}
