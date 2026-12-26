import { LoadingRegion, MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { MORTGAGE_MESSAGES } from "../../constants/mortgages";
import { SKELETON_FACT_HEIGHT } from "../../constants/skeleton";

export default function MortgageDetailSkeleton() {
  const { spacing } = useTheme();
  return (
    <LoadingRegion label={MORTGAGE_MESSAGES.loadingOne} style={{ gap: spacing.md, padding: spacing.lg }} testID="mortgage-detail-skeleton">
      <Skeleton height={28} width="70%" />
      <Skeleton height={20} width="50%" />
      <Skeleton height={SKELETON_FACT_HEIGHT} />
      <Skeleton height={SKELETON_FACT_HEIGHT} />
      <Skeleton height={MIN_TOUCH_TARGET} />
      <Skeleton height={MIN_TOUCH_TARGET} />
    </LoadingRegion>
  );
}
