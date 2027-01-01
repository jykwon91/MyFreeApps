import { LoadingRegion, MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { WRITE_ACCESS_MESSAGES } from "../../constants/writeAccess";

/** A neutral stand-in while the role is unknown, so a form never flashes before a viewer is turned away. */
export default function WriteAccessSkeleton() {
  const { spacing } = useTheme();
  return (
    <LoadingRegion label={WRITE_ACCESS_MESSAGES.loading} style={{ gap: spacing.md, padding: spacing.lg }} testID="write-access-skeleton">
      <Skeleton height={MIN_TOUCH_TARGET} />
      <Skeleton height={MIN_TOUCH_TARGET} />
      <Skeleton height={MIN_TOUCH_TARGET} />
    </LoadingRegion>
  );
}
