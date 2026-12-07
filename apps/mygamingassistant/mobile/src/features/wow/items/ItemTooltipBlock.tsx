import { ITEM_PAGE_COPY } from "@mygamingassistant/api-client/wow/data/itemPages/itemPageCopy";
import { itemStatsBlockLines } from "@mygamingassistant/api-client/wow/lib/itemPages/itemStatsBlockLines";
import type { ClientItem } from "@mygamingassistant/api-client/wow/types/clientItem";
import type { ItemPageFacts } from "@mygamingassistant/api-client/wow/types/itemPages/itemPageFacts";
import { useTheme } from "@platform/mobile";
import { View } from "react-native";
import { ITEM_TEST_IDS } from "../../../constants/wowItems";
import ItemStatsLine from "./ItemStatsLine";

interface ItemTooltipBlockProps {
  item: ClientItem;
  facts: ItemPageFacts;
  /** The item page shows what a vendor charges; the details sheet, like the game's own tooltip, does not. */
  showVendorPrice?: boolean;
}

/** The item as its in-game tooltip shows it, in the game's line order, with what a vendor charges. */
export default function ItemTooltipBlock({ item, facts, showVendorPrice = true }: ItemTooltipBlockProps) {
  const { colors, spacing, radius } = useTheme();
  return (
    <View
      accessibilityLabel={ITEM_PAGE_COPY.statsLabel}
      style={{ gap: spacing.xs, padding: spacing.lg, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }}
      testID={ITEM_TEST_IDS.tooltip}
    >
      {itemStatsBlockLines(item, facts, { vendorPrice: showVendorPrice }).map((line) => (
        <ItemStatsLine key={line.key} line={line} quality={item.quality} />
      ))}
    </View>
  );
}
