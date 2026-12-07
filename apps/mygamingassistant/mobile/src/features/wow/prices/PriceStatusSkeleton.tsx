import { LoadingRegion, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { PRICE_MESSAGES, PRICE_TEST_IDS } from "../../../constants/wowPrices";

/** Stands in for the credit line. */
export default function PriceStatusSkeleton() {
  const { spacing, fontSize } = useTheme();
  return (
    <LoadingRegion label={PRICE_MESSAGES.loading} testID={PRICE_TEST_IDS.skeleton}>
      <View style={{ gap: spacing.xs }}>
        <Skeleton height={fontSize.sm} width="100%" />
        <Skeleton height={fontSize.sm} width="40%" />
      </View>
    </LoadingRegion>
  );
}
