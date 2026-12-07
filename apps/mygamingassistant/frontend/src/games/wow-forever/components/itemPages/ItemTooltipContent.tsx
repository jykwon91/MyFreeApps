import ItemStatsBlock from "@/games/wow-forever/components/itemPages/ItemStatsBlock";
import OtherItemBlock from "@/games/wow-forever/components/itemPages/OtherItemBlock";
import RecipeItemTooltipBody from "@/games/wow-forever/components/itemPages/RecipeItemTooltipBody";
import ItemTooltipSkeleton from "@/games/wow-forever/components/itemPages/ItemTooltipSkeleton";
import { ITEM_PAGE_COPY } from "@mygamingassistant/api-client/wow/data/itemPages/itemPageCopy";
import { NO_ITEM_FACTS } from "@mygamingassistant/api-client/wow/data/itemPages/itemTooltipConfig";
import { ITEM_TOOLTIP_STATUS } from "@mygamingassistant/api-client/wow/data/itemPages/itemTooltipStatus";
import { ITEM_TOOLTIP_NOTE as NOTE } from "@mygamingassistant/api-client/wow/data/itemPages/itemTooltipStyles";
import { useItemTooltipData } from "@mygamingassistant/api-client/wow/hooks/useItemTooltipData";
import type { ClientItem } from "@mygamingassistant/api-client/wow/types/clientItem";

interface ItemTooltipContentProps {
  itemId: number;
  /** The item when the page already holds it: its stats show at once, the bind line follows. */
  item?: ClientItem;
}

/** An open tooltip's body: the in-game stats block, a skeleton while it loads, or why there are no stats. */
export default function ItemTooltipContent({ itemId, item }: ItemTooltipContentProps) {
  const state = useItemTooltipData(itemId);
  if (state.status === ITEM_TOOLTIP_STATUS.READY) {
    return <ItemStatsBlock item={item ?? state.data.item} facts={state.data.facts} showVendorPrice={false} className="shadow-lg" />;
  }
  if (item) {
    const facts = state.status === ITEM_TOOLTIP_STATUS.LOADING ? null : NO_ITEM_FACTS;
    return <ItemStatsBlock item={item} facts={facts} showVendorPrice={false} className="shadow-lg" />;
  }
  if (state.status === ITEM_TOOLTIP_STATUS.LOADING) return <ItemTooltipSkeleton />;
  if (state.status === ITEM_TOOLTIP_STATUS.RECIPE) return <RecipeItemTooltipBody data={state.data} />;
  if (state.status === ITEM_TOOLTIP_STATUS.OTHER) return <OtherItemBlock item={state.data} className="shadow-lg" />;
  if (state.status === ITEM_TOOLTIP_STATUS.MISSING) return <p className={NOTE}>{ITEM_PAGE_COPY.tooltipMissing}</p>;
  return <p className={NOTE}>Couldn't load this item's stats. Hover again to retry.</p>;
}
