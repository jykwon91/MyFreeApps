import { Skeleton, useTheme } from "@platform/mobile";
import { Text, useWindowDimensions, View } from "react-native";
import { AUCTION_TEST_IDS } from "../../../constants/wowAuctionHouse";
import { scaledTextHeight } from "../../../utils/scaledTextHeight";

interface AuctionCountProps {
  /** "1,204 items match"; undefined until the list is in. */
  count: string | undefined;
  /** Whether the list is on its way: a bar of the same height stands in for the count. */
  isPending: boolean;
}

/** How many items match. */
export default function AuctionCount({ count, isPending }: AuctionCountProps) {
  const { colors, fontSize } = useTheme();
  const { fontScale } = useWindowDimensions();
  if (count !== undefined) {
    return (
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }} testID={AUCTION_TEST_IDS.count}>
        {count}
      </Text>
    );
  }
  if (!isPending) return null;
  return (
    <View testID={AUCTION_TEST_IDS.count}>
      <Skeleton height={scaledTextHeight(fontSize.sm, fontScale)} width="40%" />
    </View>
  );
}
