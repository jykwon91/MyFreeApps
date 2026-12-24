import { LoadingRegion, MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { PHONE_CONNECTIONS_MESSAGES as PHONE } from "../../constants/connections";
import { SKELETON_SIZE } from "../../constants/peopleSkeleton";

/** The status line, the steps' toggle and the button, in the places the card puts them. */
export default function ConnectionsSkeleton() {
  const { radius, spacing } = useTheme();
  return (
    <LoadingRegion label={PHONE.loading} style={{ gap: spacing.sm }} testID="connections-skeleton">
      <Skeleton height={SKELETON_SIZE.detailsHeight} width="70%" />
      <Skeleton borderRadius={radius.md} height={MIN_TOUCH_TARGET} width="45%" />
      <Skeleton borderRadius={radius.md} height={MIN_TOUCH_TARGET} width="100%" />
    </LoadingRegion>
  );
}
