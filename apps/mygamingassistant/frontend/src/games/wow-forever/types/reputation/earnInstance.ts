/** An instance whose creatures give a faction's reputation (Classic data). */
export interface EarnInstance {
  name: string;
  creatures: number;
  /** The most one kill there gives. */
  value: number;
  maxRank: string;
}
