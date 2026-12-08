/** What a talent cell's spoken name adds to the talent's own name and state. */
export interface TalentCellLabelOptions {
  /** Why a point can't go in, said after "not open yet". */
  blocked?: string | null;
  /** Compare to Classic is on and this talent is new or changed in Forever. */
  compare?: boolean;
  /** The cell is the one picked. */
  picked?: boolean;
}
