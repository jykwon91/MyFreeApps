/** One Dungeon Set 1 piece. */
export interface TierZeroPiece {
  id: number;
  name: string;
  slot: string;
  bindOnEquip: boolean;
  /** The Dungeon Set 2 item ids for the same slot: having one counts as having this piece. */
  upgrades: readonly number[];
}
