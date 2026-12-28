import { View } from "react-native";
import { LoadingRegion, MIN_TOUCH_TARGET, Skeleton, TextLineSkeleton, useTheme } from "@platform/mobile";
import { MORTGAGE_MESSAGES } from "../../constants/mortgages";
import FactSkeleton from "../shell/FactSkeleton";

export default function MortgageDetailSkeleton() {
  const { spacing, fontSize } = useTheme();
  return (
    <LoadingRegion label={MORTGAGE_MESSAGES.loadingOne} style={{ gap: spacing.md, padding: spacing.lg }} testID="mortgage-detail-skeleton">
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
