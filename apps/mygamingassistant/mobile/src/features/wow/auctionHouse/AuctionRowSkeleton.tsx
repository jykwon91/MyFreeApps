import { Skeleton, useTheme } from "@platform/mobile";
import { useWindowDimensions, View } from "react-native";
import { AUCTION_ROW_ICON_SIZE, AUCTION_TEST_IDS } from "../../../constants/wowAuctionHouse";
import { scaledTextHeight } from "../../../utils/scaledTextHeight";

/** Stands in for a row: an icon, the name, the market value and the cheapest line. */
export default function AuctionRowSkeleton() {
  const { colors, spacing, fontSize } = useTheme();
  const { fontScale } = useWindowDimensions();
  return (
    <View
      style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: spacing.sm, borderTopWidth: 1, borderColor: colors.border }}
      testID={AUCTION_TEST_IDS.row}
    >
      <Skeleton height={AUCTION_ROW_ICON_SIZE} width={AUCTION_ROW_ICON_SIZE} />
      <View style={{ flex: 1, gap: spacing.xs }}>
        <Skeleton height={scaledTextHeight(fontSize.md, fontScale)} width="55%" />
        <Skeleton height={scaledTextHeight(fontSize.md, fontScale)} width="30%" />
        <Skeleton height={scaledTextHeight(fontSize.sm, fontScale)} width="75%" />
      </View>
    </View>
  );
}
