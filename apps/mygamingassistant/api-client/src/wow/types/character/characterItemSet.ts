/** The set an equipped item belongs to. */
export interface CharacterItemSet {
  name: string;
  /** Every item id in the set. */
  pieces: number[];
  bonuses: { needs: number; text: string; active: boolean }[];
}
