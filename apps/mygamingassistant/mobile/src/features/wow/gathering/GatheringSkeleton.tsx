import { LoadingRegion, Skeleton, useTheme } from "@platform/mobile";
import { GATHERING_MESSAGES, GATHERING_SKELETON_ZONES, GATHERING_TEST_IDS } from "../../../constants/wowGathering";

/** Stands in for the "right now" card and the zone list while the spawn data loads. */
export default function GatheringSkeleton() {
  const { spacing, fontSize } = useTheme();
  return (
    <LoadingRegion label={GATHERING_MESSAGES.loading} style={{ gap: spacing.md }} testID={GATHERING_TEST_IDS.skeleton}>
      <Skeleton height={fontSize.md * 3} />
      <Skeleton height={fontSize.md} width="35%" />
      {Array.from({ length: GATHERING_SKELETON_ZONES }, (_, row) => (
        <Skeleton height={fontSize.md * 3} key={row} />
      ))}
    </LoadingRegion>
  );
}
