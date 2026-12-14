/** An effect on a worn or tried item that the sim leaves out. */
export interface SimEffect {
  slot: string;
  /** The item's, enchant's or set's name. */
  source: string;
  /** "Equip", "Use", "Chance on hit"... */
  kind: string;
  text: string;
  /** Why the sim leaves it out. */
  reason: string;
}
