/** A side's loadout (the utilities carried this round) and the ways to change it. */
export interface BoardLoadout {
  /** The utility slugs in the loadout; empty means none is set. */
  loadout: readonly string[];
  toggle: (slug: string) => void;
  /** Empties this side's loadout, and the one kept for `landingSide` when the view is moving there. */
  clear: (landingSide?: string) => void;
}
