import { ITEM_PAGE_COPY } from "@mygamingassistant/api-client/wow/data/itemPages/itemPageCopy";
import { ITEM_TOOLTIP_STATUS } from "@mygamingassistant/api-client/wow/data/itemPages/itemTooltipStatus";
import type { ItemTooltipState } from "@mygamingassistant/api-client/wow/types/itemPages/itemTooltipState";
import { SectionError, useTheme } from "@platform/mobile";
import { Text } from "react-native";
import { ITEM_MESSAGES, ITEM_SHEET_TEST_IDS } from "../../../constants/wowItems";
import ItemTooltipBlock from "./ItemTooltipBlock";
import ItemTooltipSkeleton from "./ItemTooltipSkeleton";
import OtherItemBlock from "./OtherItemBlock";
import RecipeItemTooltipBlock from "./RecipeItemTooltipBlock";

/** An item's tooltip as its data loads, or why there are no stats. */
export default function ItemSheetTooltip({ state }: { state: ItemTooltipState }) {
  const { colors, fontSize } = useTheme();
  switch (state.status) {
    case ITEM_TOOLTIP_STATUS.LOADING:
      return <ItemTooltipSkeleton />;
    case ITEM_TOOLTIP_STATUS.ERROR:
      return <SectionError message={ITEM_MESSAGES.statsLoadError} onRetry={state.retry} retryLabel={ITEM_MESSAGES.retry} retryingLabel={ITEM_MESSAGES.retrying} />;
    case ITEM_TOOLTIP_STATUS.MISSING:
      return (
        <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground }} testID={ITEM_SHEET_TEST_IDS.missing}>
          {ITEM_PAGE_COPY.tooltipMissing}
        </Text>
      );
    case ITEM_TOOLTIP_STATUS.RECIPE:
      return <RecipeItemTooltipBlock data={state.data} />;
    case ITEM_TOOLTIP_STATUS.OTHER:
      return <OtherItemBlock item={state.data} />;
    case ITEM_TOOLTIP_STATUS.READY:
      return <ItemTooltipBlock facts={state.data.facts} item={state.data.item} showVendorPrice={false} />;
  }
}
