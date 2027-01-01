import { TALENT_SKELETON_CELLS } from "@mygamingassistant/api-client/wow/data/talents/talentConfig";
import { TALENT_CELL_PX, TALENT_GRID_HEIGHT_PX, TALENT_GRID_WIDTH_PX } from "@mygamingassistant/api-client/wow/data/talents/talentGridLayout";
import { talentCellOffset } from "@mygamingassistant/api-client/wow/lib/talents/talentArrows";
import { LoadingRegion, MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { TALENT_MESSAGES, TALENTS_TEST_IDS } from "../../../constants/wowTalents";
import WowFormScroll from "../shared/WowFormScroll";

/** The loaded screen's shape: the level row, the Copy link and Reset buttons, three tabs, the tree's heading, the row line, a grid of cells at their real places, the About row, and the bar under them. */
export default function TalentsSkeleton() {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <LoadingRegion label={TALENT_MESSAGES.loading} style={{ flex: 1 }}>
      <WowFormScroll testID={TALENTS_TEST_IDS.screen}>
        <View style={{ gap: spacing.lg }}>
          <View style={{ gap: spacing.sm }} testID={TALENTS_TEST_IDS.level}>
            <View style={{ flexDirection: "row", alignItems: "flex-end", gap: spacing.sm }}>
              <Skeleton height={MIN_TOUCH_TARGET} width={MIN_TOUCH_TARGET} />
              <View style={{ flex: 1 }}>
                <Skeleton height={MIN_TOUCH_TARGET} />
              </View>
              <Skeleton height={MIN_TOUCH_TARGET} width={MIN_TOUCH_TARGET} />
            </View>
            <Skeleton height={fontSize.sm} width="40%" />
          </View>
          <View style={{ flexDirection: "row", gap: spacing.sm }} testID={TALENTS_TEST_IDS.shareBar}>
            <View style={{ flex: 1 }}>
              <Skeleton height={MIN_TOUCH_TARGET} />
            </View>
            <View style={{ flex: 1 }}>
              <Skeleton height={MIN_TOUCH_TARGET} />
            </View>
          </View>
          <View testID={TALENTS_TEST_IDS.tabs}>
            <Skeleton height={MIN_TOUCH_TARGET + spacing.xs * 2} />
          </View>
          <View style={{ alignItems: "center", gap: spacing.md }}>
            <Skeleton height={fontSize.lg} testID={TALENTS_TEST_IDS.treeHeading} width="50%" />
            <View testID={TALENTS_TEST_IDS.tierLine}>
              <Skeleton height={fontSize.sm} width={TALENT_GRID_WIDTH_PX} />
            </View>
            <View style={{ width: TALENT_GRID_WIDTH_PX, height: TALENT_GRID_HEIGHT_PX }} testID={TALENTS_TEST_IDS.grid}>
              {TALENT_SKELETON_CELLS.map(([tier, column]) => {
                const { left, top } = talentCellOffset(tier, column);
                return <Skeleton height={TALENT_CELL_PX} key={`${tier}-${column}`} style={{ position: "absolute", left, top }} testID={TALENTS_TEST_IDS.cell} width={TALENT_CELL_PX} />;
              })}
            </View>
          </View>
          <View style={{ minHeight: MIN_TOUCH_TARGET, justifyContent: "center", borderTopWidth: 1, borderColor: colors.border }} testID={TALENTS_TEST_IDS.about}>
            <Skeleton height={fontSize.md} width="55%" />
          </View>
        </View>
      </WowFormScroll>
      <View style={{ gap: spacing.sm, padding: spacing.lg, borderTopWidth: 1, borderColor: colors.border }} testID={TALENTS_TEST_IDS.bar}>
        <Skeleton height={fontSize.md} width="70%" />
        <Skeleton height={fontSize.sm} width="30%" />
      </View>
    </LoadingRegion>
  );
}
