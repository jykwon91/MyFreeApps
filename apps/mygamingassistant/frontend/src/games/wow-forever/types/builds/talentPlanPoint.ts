/** One point of a suggested build: the level it's spent at and what it goes into. */
export interface TalentPlanPoint {
  level: number;
  tree: number;
  talent: number;
  name: string;
  /** The talent's rank once this point is in. */
  rank: number;
  maxRank: number;
}
