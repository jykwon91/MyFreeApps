import { View } from "react-native";
import { LoadingRegion, MIN_TOUCH_TARGET, Skeleton, TextLineSkeleton, useTheme } from "@platform/mobile";
import { PROPERTY_MESSAGES } from "../../constants/properties";
import FactSkeleton from "../shell/FactSkeleton";

export default function PropertyDetailSkeleton() {
  const { spacing, fontSize } = useTheme();
  return (
    <LoadingRegion label={PROPERTY_MESSAGES.loadingOne} style={{ gap: spacing.md, padding: spacing.lg }} testID="property-detail-skeleton">
      <View style={{ gap: spacing.xs }}>
        <TextLineSkeleton fontSize={fontSize.xl} fontWeight="600" width="70%" />
        <TextLineSkeleton fontSize={fontSize.md} width="50%" />
      </View>
      <FactSkeleton />
      <Skeleton height={MIN_TOUCH_TARGET} />
      <Skeleton height={MIN_TOUCH_TARGET} />
    </LoadingRegion>
  );
}
