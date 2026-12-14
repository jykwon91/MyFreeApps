/** One talent with points in it. `id` is Blizzard's, the same as MGA's talent tree files. */
export interface SimTalentPick {
  readonly id: number;
  readonly rank: number;
}
