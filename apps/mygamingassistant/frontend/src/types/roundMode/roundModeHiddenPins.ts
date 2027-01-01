/** Pins the utility chips or the loadout hide from round mode, and the ways to bring them back. */
export interface RoundModeHiddenPins {
  /** How many lineups are pinned for this map and side. */
  pinCount: number;
  /** The utilities in the loadout; empty when there is none. */
  loadout: string[];
  onClearLoadout: () => void;
  onClearFilters: () => void;
}
