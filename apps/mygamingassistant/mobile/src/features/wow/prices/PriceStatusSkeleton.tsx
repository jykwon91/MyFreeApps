import { LoadingRegion, Skeleton, useTheme } from "@platform/mobile";
import { PRICE_MESSAGES, PRICE_TEST_IDS } from "../../../constants/wowPrices";

/** Stands in for the credit line. */
export default function PriceStatusSkeleton() {
  const { fontSize } = useTheme();
  return (
    <LoadingRegion label={PRICE_MESSAGES.loading} testID={PRICE_TEST_IDS.skeleton}>
      <Skeleton height={fontSize.sm} width="80%" />
    </LoadingRegion>
  );
}
