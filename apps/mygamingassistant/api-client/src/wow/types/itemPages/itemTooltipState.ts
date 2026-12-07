import type { ITEM_TOOLTIP_STATUS } from "../../data/itemPages/itemTooltipStatus";
import type { ItemTooltipData } from "./itemTooltipData";
import type { OtherItem } from "./otherItem";
import type { RecipeItemTooltipData } from "./recipeItemTooltipData";

type Status = typeof ITEM_TOOLTIP_STATUS;

/**
 * An item tooltip's data while its shard loads; MISSING = the item isn't in the Forever files;
 * RECIPE = it isn't either, but the profession data knows the recipe it teaches;
 * OTHER = a reward item that is neither, with its own text.
 */
export type ItemTooltipState =
  | { status: Status["LOADING"] }
  | { status: Status["ERROR"]; retry: () => void }
  | { status: Status["MISSING"] }
  | { status: Status["RECIPE"]; data: RecipeItemTooltipData }
  | { status: Status["OTHER"]; data: OtherItem }
  | { status: Status["READY"]; data: ItemTooltipData };
