import { ITEM_TOOLTIP_STATUS } from "@mygamingassistant/api-client/wow/data/itemPages/itemTooltipStatus";
import type { ItemTooltipState } from "@mygamingassistant/api-client/wow/types/itemPages/itemTooltipState";

/**
 * Whether an item's sheet may lead to its page. Only items with a page do: one with no tooltip (herbs, ore, cloth,
 * potions, writs, crates) or a recipe item opens "Item not found", and while the tooltip loads or fails nothing is known.
 */
export function offersItemPage(state: ItemTooltipState): boolean {
  return state.status === ITEM_TOOLTIP_STATUS.READY || state.status === ITEM_TOOLTIP_STATUS.OTHER;
}
