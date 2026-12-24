import { DIRECTIONS_COPY } from "@mygamingassistant/api-client/wow/data/worldMap/directionsCopy";
import { LoadingRegion, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { DIRECTION_STEP_BADGE_SIZE, DIRECTIONS_SKELETON_STEPS, DIRECTIONS_TEST_IDS } from "../../../../constants/wowDirections";

/** The steps while the walking routes load: a number and two lines per step, as tall as the loaded ones. */
export default function DirectionsStepsSkeleton() {
  const { spacing, fontSize } = useTheme();
  return (
    <LoadingRegion label={DIRECTIONS_COPY.findingWalk} style={{ gap: spacing.md }} testID={DIRECTIONS_TEST_IDS.skeleton}>
      {Array.from({ length: DIRECTIONS_SKELETON_STEPS }, (_, index) => (
        <View key={index} style={{ flexDirection: "row", gap: spacing.md }} testID={DIRECTIONS_TEST_IDS.skeletonStep}>
          <Skeleton height={DIRECTION_STEP_BADGE_SIZE} width={DIRECTION_STEP_BADGE_SIZE} />
          <View style={{ flex: 1, gap: spacing.xs }}>
            <Skeleton height={fontSize.md} width="90%" />
            <Skeleton height={fontSize.md} width="60%" />
          </View>
        </View>
      ))}
    </LoadingRegion>
  );
}
