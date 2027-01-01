import { LoadingRegion, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { GATHERING_MESSAGES, GATHERING_SKELETON_ZONES, GATHERING_TEST_IDS } from "../../../constants/wowGathering";
import DirectionsLinkSkeleton from "../shared/DirectionsLinkSkeleton";

/** Stands in for the "right now" card and the zone list while the spawn data loads: each zone is its lines, then its Directions link. */
export default function GatheringSkeleton() {
  const { spacing, fontSize } = useTheme();
  return (
    <LoadingRegion label={GATHERING_MESSAGES.loading} style={{ gap: spacing.md }} testID={GATHERING_TEST_IDS.skeleton}>
      <Skeleton height={fontSize.md * 3} />
      <Skeleton height={fontSize.md} width="35%" />
      {Array.from({ length: GATHERING_SKELETON_ZONES }, (_, row) => (
        <View key={row} style={{ gap: spacing.xs }} testID={GATHERING_TEST_IDS.zoneSkeleton}>
          <Skeleton height={fontSize.md * 3} />
          <DirectionsLinkSkeleton testID={GATHERING_TEST_IDS.directionsSkeleton} />
        </View>
      ))}
    </LoadingRegion>
  );
}
