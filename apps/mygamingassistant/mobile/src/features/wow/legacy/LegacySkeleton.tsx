import { LoadingRegion, MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { TALENT_CELL_PX } from "@mygamingassistant/api-client/wow/data/talents/talentGridLayout";
import { talentCellOffset } from "@mygamingassistant/api-client/wow/lib/talents/talentArrows";
import { View } from "react-native";
import { LEGACY_MESSAGES, LEGACY_SKELETON, LEGACY_TEST_IDS } from "../../../constants/wowLegacy";
import { legacyGridPx } from "../../../utils/legacyGridPx";
import WowFormScroll from "../shared/WowFormScroll";

/** Stands in for the page: the About row, the tabs, one tree's grid, the summary card, then a card per category and per reward. */
export default function LegacySkeleton() {
  const { colors, spacing, radius, fontSize } = useTheme();
  const box = { gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card } as const;
  const { width, height } = legacyGridPx(LEGACY_SKELETON.gridCols, LEGACY_SKELETON.gridRows);
  return (
    <LoadingRegion label={LEGACY_MESSAGES.loading} style={{ flex: 1 }}>
      <WowFormScroll testID={LEGACY_TEST_IDS.screen}>
        <View style={{ gap: spacing.lg }}>
          <View testID={LEGACY_TEST_IDS.skeletonAbout}>
            <Skeleton height={MIN_TOUCH_TARGET} />
          </View>
          <View testID={LEGACY_TEST_IDS.tabs}>
            <Skeleton height={MIN_TOUCH_TARGET + spacing.xs * 2} />
          </View>
          <View style={{ alignItems: "center", gap: spacing.md }} testID={LEGACY_TEST_IDS.tree}>
            <Skeleton height={fontSize.lg} testID={LEGACY_TEST_IDS.treeHeading} width="50%" />
            <View style={{ width, height }} testID={LEGACY_TEST_IDS.grid}>
              {LEGACY_SKELETON.cells.map(([row, column]) => {
                const { left, top } = talentCellOffset(row, column);
                return <Skeleton height={TALENT_CELL_PX} key={`${row}-${column}`} style={{ position: "absolute", left, top }} testID={LEGACY_TEST_IDS.node} width={TALENT_CELL_PX} />;
              })}
            </View>
          </View>
          <View style={box} testID={LEGACY_TEST_IDS.summary}>
            <Skeleton height={fontSize.sm} width="30%" />
            <Skeleton height={fontSize.lg} width="45%" />
            <Skeleton height={fontSize.md} width="35%" />
            <Skeleton height={fontSize.sm} width="90%" />
          </View>
          <View style={{ gap: spacing.md }} testID={LEGACY_TEST_IDS.challenges}>
            <Skeleton height={fontSize.lg} width="55%" />
            {Array.from({ length: LEGACY_SKELETON.categories }, (_, index) => (
              <View key={index} style={box} testID={LEGACY_TEST_IDS.skeletonCategory}>
                <Skeleton height={fontSize.md} width="40%" />
                <Skeleton height={fontSize.sm} width="25%" />
              </View>
            ))}
          </View>
          <View style={{ gap: spacing.md }} testID={LEGACY_TEST_IDS.rewards}>
            <Skeleton height={fontSize.lg} width="50%" />
            {Array.from({ length: LEGACY_SKELETON.rewards }, (_, index) => (
              <View key={index} style={box} testID={LEGACY_TEST_IDS.skeletonReward}>
                <Skeleton height={fontSize.md} width="60%" />
                <Skeleton height={fontSize.sm} width="90%" />
              </View>
            ))}
          </View>
        </View>
      </WowFormScroll>
      <View style={{ gap: spacing.sm, padding: spacing.lg, borderTopWidth: 1, borderColor: colors.border }} testID={LEGACY_TEST_IDS.bar}>
        <Skeleton height={fontSize.md} width="70%" />
        <Skeleton height={fontSize.sm} width="30%" />
      </View>
    </LoadingRegion>
  );
}
