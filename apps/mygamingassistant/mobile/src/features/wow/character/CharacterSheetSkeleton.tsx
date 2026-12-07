import { CHIP_HEIGHT, LoadingRegion, MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import {
  CHARACTER_ITEM_ICON_SIZE,
  CHARACTER_MESSAGES,
  CHARACTER_RENDER_HEIGHT,
  CHARACTER_SKELETON_CHIP_WIDTH,
  CHARACTER_SECTION_IDS,
  CHARACTER_SKELETON_CHIPS,
  CHARACTER_SKELETON_DUNGEON_ROWS,
  CHARACTER_SKELETON_SLOTS,
  CHARACTER_SKELETON_SUMMARY_ROWS,
  CHARACTER_SKELETON_TAB_ROWS,
  CHARACTER_TEST_IDS,
} from "../../../constants/wowCharacter";
import SkeletonLine from "../../shared/SkeletonLine";
import CharacterStatRowsSkeleton from "./CharacterStatRowsSkeleton";

/** The loaded sheet's shape: picture, who they are, the button, gear rows, then the stats. */
export default function CharacterSheetSkeleton() {
  const { colors, spacing, radius, fontSize } = useTheme();
  const box = { borderWidth: 1, borderRadius: radius.md, borderColor: colors.border };

  return (
    <LoadingRegion label={CHARACTER_MESSAGES.loadingSheet} style={{ gap: spacing.lg }}>
      <View style={{ gap: spacing.sm }}>
        <Skeleton height={CHARACTER_RENDER_HEIGHT} testID={CHARACTER_TEST_IDS.render} />
        <SkeletonLine testID={CHARACTER_TEST_IDS.name} textStyle={{ fontSize: fontSize.xl }} width="50%" />
        <SkeletonLine testID={CHARACTER_TEST_IDS.line} textStyle={{ fontSize: fontSize.md }} width="70%" />
        <View style={{ flexDirection: "row", gap: spacing.sm }} testID={CHARACTER_TEST_IDS.chips}>
          {Array.from({ length: CHARACTER_SKELETON_CHIPS }, (_, index) => (
            <Skeleton height={fontSize.xl} key={index} width={CHARACTER_SKELETON_CHIP_WIDTH} />
          ))}
        </View>
        <SkeletonLine textStyle={{ fontSize: fontSize.sm }} width="65%" />
        <Skeleton height={MIN_TOUCH_TARGET} testID={CHARACTER_TEST_IDS.use} />
        <SkeletonLine textStyle={{ fontSize: fontSize.xs }} />
        <SkeletonLine textStyle={{ fontSize: fontSize.xs }} width="60%" />
      </View>
      <View style={{ gap: spacing.sm }} testID={CHARACTER_TEST_IDS.gear}>
        <SkeletonLine textStyle={{ fontSize: fontSize.lg }} width="20%" />
        {Array.from({ length: CHARACTER_SKELETON_SLOTS }, (_, index) => (
          <View key={index} style={{ ...box, flexDirection: "row", gap: spacing.md, padding: spacing.md }} testID={CHARACTER_TEST_IDS.slot}>
            <Skeleton height={CHARACTER_ITEM_ICON_SIZE} width={CHARACTER_ITEM_ICON_SIZE} />
            <View style={{ flex: 1, gap: spacing.xs }}>
              <SkeletonLine textStyle={{ fontSize: fontSize.md }} width="70%" />
              <SkeletonLine textStyle={{ fontSize: fontSize.xs }} width="35%" />
              <SkeletonLine textStyle={{ fontSize: fontSize.sm }} width="85%" />
            </View>
          </View>
        ))}
        <SkeletonLine textStyle={{ fontSize: fontSize.xs }} width="90%" />
      </View>
      <View style={{ gap: spacing.md }} testID={CHARACTER_TEST_IDS.stats}>
        <SkeletonLine textStyle={{ fontSize: fontSize.lg }} width="20%" />
        <CharacterStatRowsSkeleton count={CHARACTER_SKELETON_SUMMARY_ROWS} testID={CHARACTER_TEST_IDS.summary} />
        <View style={{ gap: spacing.sm }}>
          <Skeleton height={MIN_TOUCH_TARGET + spacing.sm} testID={CHARACTER_TEST_IDS.statTabs} />
          <CharacterStatRowsSkeleton count={CHARACTER_SKELETON_TAB_ROWS} testID={CHARACTER_TEST_IDS.tabLines} />
        </View>
        <Skeleton height={MIN_TOUCH_TARGET + spacing.lg} testID={CHARACTER_TEST_IDS.resistances} />
        <SkeletonLine textStyle={{ fontSize: fontSize.xs }} width="80%" />
      </View>
      {CHARACTER_SECTION_IDS.map((id) => (
        <View key={id} style={{ ...box, gap: spacing.xs, padding: spacing.md }} testID={CHARACTER_TEST_IDS[id]}>
          <View style={{ minHeight: MIN_TOUCH_TARGET, justifyContent: "center" }}>
            <SkeletonLine textStyle={{ fontSize: fontSize.lg }} width="35%" />
          </View>
          <SkeletonLine textStyle={{ fontSize: fontSize.sm }} width="60%" />
          {id === "dungeons" ? <SkeletonLine textStyle={{ fontSize: fontSize.sm }} width="50%" /> : null}
          {id === "dungeons"
            ? Array.from({ length: CHARACTER_SKELETON_DUNGEON_ROWS }, (_, index) => (
                <View key={index} style={{ gap: spacing.xs, paddingVertical: spacing.sm, borderTopWidth: 1, borderColor: colors.border }}>
                  <SkeletonLine textStyle={{ fontSize: fontSize.md }} width="55%" />
                  <SkeletonLine textStyle={{ fontSize: fontSize.sm }} width="75%" />
                  <Skeleton height={CHIP_HEIGHT} width={CHARACTER_SKELETON_CHIP_WIDTH} />
                </View>
              ))
            : null}
          {id === "dungeons" ? <SkeletonLine textStyle={{ fontSize: fontSize.xs }} width="80%" /> : null}
        </View>
      ))}
    </LoadingRegion>
  );
}
