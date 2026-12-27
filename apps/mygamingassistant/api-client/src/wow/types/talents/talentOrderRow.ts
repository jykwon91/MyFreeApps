/** One line of the spend order: the level that point is spent at, and which talent it went into. */
export interface TalentOrderRow {
  /** Where the point sits in the order (also its key: the same talent appears once per rank). */
  index: number;
  level: number;
  treeName: string;
  talentName: string;
  /** The talent's icon file id; 0 when the talent can't be found. */
  icon: number;
  /** The newest point, the only one with an undo. */
  isLast: boolean;
}
