import { ITEM_BROWSER_SKELETON_ROWS } from "@mygamingassistant/api-client/wow/data/itemBrowser/itemBrowserConfig";
import { LoadingRegion, MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { ITEM_MESSAGES, ITEM_ROW_ICON_SIZE, ITEM_SKELETON_ABOUT_TEST_ID, ITEMS_TEST_IDS } from "../../../constants/wowItems";

/** Stands in for the list: search, the filter bar, the count, then rows of an icon, two lines and a chevron. */
export default function ItemsSkeleton() {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <LoadingRegion label={ITEM_MESSAGES.loadingList} style={{ gap: spacing.md }}>
      <View testID={ITEMS_TEST_IDS.search}>
        <Skeleton height={MIN_TOUCH_TARGET} />
      </View>
      <View style={{ flexDirection: "row", gap: spacing.sm }} testID={ITEMS_TEST_IDS.filterBar}>
        <Skeleton height={MIN_TOUCH_TARGET} width="30%" />
        <Skeleton height={MIN_TOUCH_TARGET} width="25%" />
      </View>
      <View testID={ITEMS_TEST_IDS.count}>
        <Skeleton height={fontSize.sm} width="40%" />
      </View>
      <View style={{ minHeight: MIN_TOUCH_TARGET, justifyContent: "center", borderTopWidth: 1, borderColor: colors.border }} testID={ITEM_SKELETON_ABOUT_TEST_ID}>
        <Skeleton height={fontSize.md} width="45%" />
      </View>
      {Array.from({ length: ITEM_BROWSER_SKELETON_ROWS }, (_, index) => (
        <View
          key={index}
          style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingTop: spacing.sm, borderTopWidth: 1, borderColor: colors.border }}
          testID={ITEMS_TEST_IDS.row}
        >
          <Skeleton height={ITEM_ROW_ICON_SIZE} width={ITEM_ROW_ICON_SIZE} />
          <View style={{ flex: 1, gap: spacing.xs }}>
            <Skeleton height={fontSize.md} width="55%" />
            <Skeleton height={fontSize.sm} width="75%" />
          </View>
          <Skeleton height={fontSize.md} width={fontSize.md} />
        </View>
      ))}
    </LoadingRegion>
  );
}
