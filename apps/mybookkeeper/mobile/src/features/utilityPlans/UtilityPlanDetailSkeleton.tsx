import { LoadingRegion, MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { UTILITY_PLAN_MESSAGES } from "../../constants/utilityPlans";
import FactSkeleton from "../shell/FactSkeleton";

export default function UtilityPlanDetailSkeleton() {
  const { spacing } = useTheme();
  return (
    <LoadingRegion label={UTILITY_PLAN_MESSAGES.loadingOne} style={{ gap: spacing.md, padding: spacing.lg }} testID="utility-plan-detail-skeleton">
      <Skeleton height={28} width="70%" />
      <Skeleton height={20} width="50%" />
      <FactSkeleton />
      <FactSkeleton />
      <Skeleton height={MIN_TOUCH_TARGET} />
      <Skeleton height={MIN_TOUCH_TARGET} />
    </LoadingRegion>
  );
}
