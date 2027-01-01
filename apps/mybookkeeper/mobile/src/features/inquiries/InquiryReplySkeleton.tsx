import { LoadingRegion, MIN_TOUCH_TARGET, Skeleton, useScaledFieldHeight, useTheme } from "@platform/mobile";
import { REPLY_BODY_MIN_HEIGHT } from "../../constants/replies";

export default function InquiryReplySkeleton() {
  const { spacing } = useTheme();
  const body = useScaledFieldHeight(REPLY_BODY_MIN_HEIGHT);
  return (
    <LoadingRegion label="Loading this inquiry" style={{ gap: spacing.md, padding: spacing.lg }}>
      <Skeleton height={20} width="60%" />
      <Skeleton height={MIN_TOUCH_TARGET} />
      <Skeleton height={body} />
    </LoadingRegion>
  );
}
