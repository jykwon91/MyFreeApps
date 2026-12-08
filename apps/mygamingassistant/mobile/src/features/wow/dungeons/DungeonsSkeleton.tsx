import { LoadingRegion, MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { DUNGEON_TEST_IDS, DUNGEONS_MESSAGES, DUNGEONS_SKELETON_ROWS } from "../../../constants/wowDungeons";

/** Stands in for the list: rows with a name and a line of facts. */
export default function DungeonsSkeleton() {
  const { spacing, fontSize } = useTheme();
  return (
    <LoadingRegion label={DUNGEONS_MESSAGES.loading}>
      {Array.from({ length: DUNGEONS_SKELETON_ROWS }, (_, index) => (
        <View key={index} style={{ minHeight: MIN_TOUCH_TARGET, justifyContent: "center", gap: spacing.xs, paddingVertical: spacing.sm }} testID={DUNGEON_TEST_IDS.row}>
          <Skeleton height={fontSize.md} width="55%" />
          <Skeleton height={fontSize.sm} width="75%" />
        </View>
      ))}
    </LoadingRegion>
  );
}
