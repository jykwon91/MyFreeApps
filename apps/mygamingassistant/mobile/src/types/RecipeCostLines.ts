/** What a recipe's open row says about cost: all words, so a screen reader reads them as they stand. */
export interface RecipeCostLines {
  /** "~1s 20c", "at least ~1s 20c" when a material has no price, or "no auction price"; null when the recipe lists no materials. */
  materials: string | null;
  /** The materials left out of the sum for want of a price, as the website words it; null when all are counted or none is. */
  notCounted: string | null;
  /** What buying one of the made item costs, or "no auction price"; null when it makes nothing. */
  buy: string | null;
  /** "Cheaper to craft: saves ~3g per craft." or null. */
  verdict: string | null;
}
