import type { SourceLookup } from "../data/sourceDecode";
import type { ConsumableRecord } from "./consumable";
import type { FoodRecord } from "./food";

/** Everything the food pages read, loaded together: the cooked foods, the conjured and bought ones, and where recipes and ingredients come from. */
export interface FoodPageData {
  foods: readonly FoodRecord[];
  /** Cooked item id -> the Cooking skill a Classic trainer asks. */
  trainerSkills: Readonly<Record<string, number>>;
  consumables: readonly ConsumableRecord[];
  sources: SourceLookup;
  /** The client build the food data was read from, e.g. "1.60.1.70707". */
  build: string;
  /** The Classic database the sources come from, without its revision. */
  sourcesName: string;
}
