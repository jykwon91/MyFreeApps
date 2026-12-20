/** What a recipe's open row says about cost: all words, so a screen reader reads them as they stand. */
export interface RecipeCostLines {
  /** "~1s 20c", or "At least ~1s 20c" when a material has no price. */
  materials: string;
  /** The materials left out of the sum for want of a price; null when all are counted. */
  unpriced: string | null;
  /** What buying one of the made item costs; null when it has no auction price or makes nothing. */
  buy: string | null;
  /** "Cheaper to craft: saves ~3g per craft." or null. */
  verdict: string | null;
}
