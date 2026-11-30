import { LoadingRegion, Skeleton, useTheme } from "@platform/mobile";
import type { AppLoadingSkeletonProps } from "../../types/AppLoadingSkeletonProps";

/** Shown in place of the app while a gate waits to know whether to open it: a header and two cards, like Home. */
export default function AppLoadingSkeleton({ label, testID }: AppLoadingSkeletonProps) {
  const { colors, spacing } = useTheme();
  return (
    <LoadingRegion label={label} style={{ flex: 1, gap: spacing.md, padding: spacing.lg, backgroundColor: colors.background }} testID={testID}>
      <Skeleton height={32} />
      <Skeleton height={120} />
      <Skeleton height={120} />
    </LoadingRegion>
  );
}
