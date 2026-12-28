import { View } from "react-native";
import { LoadingRegion, Skeleton, TextLineSkeleton, useTheme } from "@platform/mobile";
import { INSURANCE_MESSAGES } from "../../constants/insurance";
import FactSkeleton from "../shell/FactSkeleton";

export default function PolicyDetailSkeleton() {
  const { spacing, fontSize } = useTheme();
  return (
    <LoadingRegion label={INSURANCE_MESSAGES.loadingOne} style={{ gap: spacing.md, padding: spacing.lg }} testID="policy-detail-skeleton">
      <View style={{ gap: spacing.xs }}>
        <TextLineSkeleton fontSize={fontSize.xl} fontWeight="600" width="70%" />
        <TextLineSkeleton fontSize={fontSize.md} width="50%" />
      </View>
      <FactSkeleton />
      <FactSkeleton />
      <FactSkeleton />
      <Skeleton height={80} />
    </LoadingRegion>
  );
}
