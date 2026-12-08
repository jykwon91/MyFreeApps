import { LoadingRegion, MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { DUNGEON_SKELETON, DUNGEON_TEST_IDS, DUNGEONS_MESSAGES } from "../../../constants/wowDungeons";

/** Stands in for the dungeon page: its name, four fact rows, where it is (a zone, a flight-path block of two, two doors), the faction bar, two quest lines of three steps, and the bosses heading over three boss headers. */
export default function DungeonSkeleton() {
  const { colors, spacing, radius, fontSize } = useTheme();
  const card = { gap: spacing.sm, padding: spacing.lg, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card } as const;
  return (
    <LoadingRegion label={DUNGEONS_MESSAGES.loadingDungeon} style={{ gap: spacing.lg }}>
      <View style={{ gap: spacing.xs }} testID={DUNGEON_TEST_IDS.header}>
        <Skeleton height={fontSize.xl} width="60%" />
        <Skeleton height={fontSize.sm} width="35%" />
      </View>
      <View style={card}>
        <Skeleton height={fontSize.lg} width="40%" />
        {Array.from({ length: DUNGEON_SKELETON.facts }, (_, index) => (
          <View key={index} style={{ gap: spacing.xs }} testID={DUNGEON_TEST_IDS.fact}>
            <Skeleton height={fontSize.sm} width="30%" />
            <Skeleton height={fontSize.md} width="55%" />
          </View>
        ))}
      </View>
      <View style={card} testID={DUNGEON_TEST_IDS.where}>
        <Skeleton height={fontSize.lg} width="35%" />
        <View testID={DUNGEON_TEST_IDS.zone}>
          <Skeleton height={fontSize.md} width="60%" />
        </View>
        <View style={{ gap: spacing.xs }} testID={DUNGEON_TEST_IDS.flight}>
          <Skeleton height={fontSize.sm} width="50%" />
          {Array.from({ length: DUNGEON_SKELETON.flights }, (_, index) => (
            <Skeleton height={fontSize.md} key={index} width="70%" />
          ))}
        </View>
        {Array.from({ length: DUNGEON_SKELETON.doors }, (_, index) => (
          <View key={index} testID={DUNGEON_TEST_IDS.door}>
            <Skeleton height={fontSize.md} width="45%" />
          </View>
        ))}
      </View>
      <View testID={DUNGEON_TEST_IDS.factionBar}>
        <Skeleton height={MIN_TOUCH_TARGET} />
      </View>
      <View style={card} testID={DUNGEON_TEST_IDS.beforeYouGo}>
        <Skeleton height={fontSize.lg} width="40%" />
        {Array.from({ length: DUNGEON_SKELETON.lines }, (_, line) => (
          <View key={line} style={{ gap: spacing.sm }} testID={DUNGEON_TEST_IDS.line}>
            <Skeleton height={fontSize.md} width="50%" />
            {Array.from({ length: DUNGEON_SKELETON.steps }, (_, step) => (
              <View key={step} style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }} testID={DUNGEON_TEST_IDS.step}>
                <Skeleton height={MIN_TOUCH_TARGET} width={MIN_TOUCH_TARGET} />
                <Skeleton height={fontSize.md} width="60%" />
              </View>
            ))}
          </View>
        ))}
      </View>
      <View style={card} testID={DUNGEON_TEST_IDS.quests}>
        <Skeleton height={fontSize.lg} width="25%" />
        <Skeleton height={fontSize.sm} width="40%" />
      </View>
      <View style={{ gap: spacing.sm }} testID={DUNGEON_TEST_IDS.bosses}>
        <Skeleton height={fontSize.lg} width="30%" />
        {Array.from({ length: DUNGEON_SKELETON.bosses }, (_, index) => (
          <View key={index} style={card} testID={DUNGEON_TEST_IDS.boss}>
            <Skeleton height={fontSize.lg} width="50%" />
            <Skeleton height={fontSize.sm} width="25%" />
          </View>
        ))}
      </View>
    </LoadingRegion>
  );
}
