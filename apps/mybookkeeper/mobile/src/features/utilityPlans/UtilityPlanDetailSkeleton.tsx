import { View } from "react-native";
import { LoadingRegion, MIN_TOUCH_TARGET, Skeleton, TextLineSkeleton, useTheme } from "@platform/mobile";
import { UTILITY_PLAN_MESSAGES } from "../../constants/utilityPlans";
import FactSkeleton from "../shell/FactSkeleton";

export default function UtilityPlanDetailSkeleton() {
  const { spacing, fontSize } = useTheme();
  return (
    <LoadingRegion label={UTILITY_PLAN_MESSAGES.loadingOne} style={{ gap: spacing.md, padding: spacing.lg }} testID="utility-plan-detail-skeleton">
      <View style={{ gap: spacing.xs }}>
        <TextLineSkeleton fontSize={fontSize.xl} fontWeight="600" width="70%" />
        <TextLineSkeleton fontSize={fontSize.md} width="50%" />
      </View>
      <FactSkeleton />
      <FactSkeleton />
      <Skeleton height={MIN_TOUCH_TARGET} />
      <Skeleton height={MIN_TOUCH_TARGET} />
    </LoadingRegion>
  );
}
