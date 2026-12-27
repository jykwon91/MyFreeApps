import { LoadingRegion, MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { MORTGAGE_MESSAGES } from "../../constants/mortgages";
import FactSkeleton from "../shell/FactSkeleton";

export default function MortgageDetailSkeleton() {
  const { spacing } = useTheme();
  return (
    <LoadingRegion label={MORTGAGE_MESSAGES.loadingOne} style={{ gap: spacing.md, padding: spacing.lg }} testID="mortgage-detail-skeleton">
      <Skeleton height={28} width="70%" />
      <Skeleton height={20} width="50%" />
      <FactSkeleton />
      <FactSkeleton />
      <Skeleton height={MIN_TOUCH_TARGET} />
      <Skeleton height={MIN_TOUCH_TARGET} />
    </LoadingRegion>
  );
}
