import { LoadingRegion, MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { RACE_MESSAGES, RACIAL_ICON_SIZE, RACE_SKELETON_CLASS_CHIPS, RACE_SKELETON_RACIALS } from "../../../constants/wowRaces";

/** Stands in for a race: faction, starting zone, class chips, then racials with their icons. */
export default function RaceSkeleton() {
  const { spacing, fontSize } = useTheme();
  return (
    <LoadingRegion label={RACE_MESSAGES.loadingRace} style={{ gap: spacing.lg }}>
      <Skeleton height={fontSize.md} width="25%" />
      <Skeleton height={fontSize.md} width="65%" />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        {Array.from({ length: RACE_SKELETON_CLASS_CHIPS }, (_, index) => (
          <Skeleton height={MIN_TOUCH_TARGET} key={index} width="30%" />
        ))}
      </View>
      {Array.from({ length: RACE_SKELETON_RACIALS }, (_, index) => (
        <View key={index} style={{ flexDirection: "row", gap: spacing.md }}>
          <Skeleton height={RACIAL_ICON_SIZE} width={RACIAL_ICON_SIZE} />
          <View style={{ flex: 1, gap: spacing.xs }}>
            <Skeleton height={fontSize.md} width="45%" />
            <Skeleton height={fontSize.md} />
            <Skeleton height={fontSize.md} width="80%" />
          </View>
        </View>
      ))}
    </LoadingRegion>
  );
}
