/** The lineups pinned for one game, map and side, and the ways to change them. */
export interface BoardPins {
  /** First pinned first. */
  pinnedIds: readonly string[];
  isPinned: (lineupId: string) => boolean;
  pin: (lineupId: string) => void;
  /** Pins each that isn't pinned yet, in this order after the ones already there. */
  pinMany: (lineupIds: readonly string[]) => void;
  unpin: (lineupId: string) => void;
}
