import { LoadingRegion, MIN_TOUCH_TARGET, Skeleton, TextLineSkeleton, useTheme } from "@platform/mobile";
import { PROPERTY_MESSAGES } from "../../constants/properties";
import FactSkeleton from "../shell/FactSkeleton";

export default function PropertyDetailSkeleton() {
  const { spacing, fontSize } = useTheme();
  return (
    <LoadingRegion label={PROPERTY_MESSAGES.loadingOne} style={{ gap: spacing.md, padding: spacing.lg }} testID="property-detail-skeleton">
      <TextLineSkeleton fontSize={fontSize.xl} fontWeight="600" width="70%" />
      <TextLineSkeleton fontSize={fontSize.md} width="50%" />
      <FactSkeleton />
      <Skeleton height={MIN_TOUCH_TARGET} />
      <Skeleton height={MIN_TOUCH_TARGET} />
    </LoadingRegion>
  );
}
