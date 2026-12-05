import { DOWNRANK_COPY } from "@mygamingassistant/api-client/wow/data/downrank/downrankCopy";
import { LoadingRegion, MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import {
  DOWNRANK_FAMILY_ICON_SIZE,
  DOWNRANK_SKELETON_CARDS,
  DOWNRANK_SKELETON_DETAIL_WIDTHS,
  DOWNRANK_SKELETON_FIGURES,
  DOWNRANK_SKELETON_HINT_WIDTHS,
  DOWNRANK_SKELETON_NUMBERS,
  DOWNRANK_SKELETON_PICKERS,
  DOWNRANK_SKELETON_PICKS,
  DOWNRANK_TEST_IDS,
} from "../../../constants/wowDownrank";

/** The loaded screen's shape: the inputs card, the suggestions, a heading, rank cards, then the formula's row. */
export default function DownrankSkeleton() {
  const { colors, spacing, radius, fontSize } = useTheme();
  const card = { gap: spacing.md, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border };
  const pair = { flexDirection: "row" as const, gap: spacing.md };
  return (
    <LoadingRegion label={DOWNRANK_COPY.loading} style={{ gap: spacing.lg }}>
      <View style={card} testID={DOWNRANK_TEST_IDS.inputs}>
        {Array.from({ length: DOWNRANK_SKELETON_PICKERS }, (_, index) => (
          <View key={index} style={{ gap: spacing.xs }}>
            <Skeleton height={fontSize.sm} width="25%" />
            <Skeleton height={MIN_TOUCH_TARGET} />
          </View>
        ))}
        <View style={pair}>
          {Array.from({ length: DOWNRANK_SKELETON_NUMBERS }, (_, index) => (
            <View key={index} style={{ flex: 1, gap: spacing.xs }}>
              <Skeleton height={fontSize.sm} width="60%" />
              <Skeleton height={MIN_TOUCH_TARGET} />
            </View>
          ))}
        </View>
        <Skeleton height={MIN_TOUCH_TARGET} />
      </View>
      <View style={card} testID={DOWNRANK_TEST_IDS.suggestions}>
        <Skeleton height={fontSize.lg} width="50%" />
        {Array.from({ length: DOWNRANK_SKELETON_PICKS }, (_, index) => (
          <View key={index} style={{ gap: spacing.sm }}>
            <Skeleton height={fontSize.md} width="75%" />
            <Skeleton height={MIN_TOUCH_TARGET} />
            <View style={pair}>
              <View style={{ flex: 1 }}>
                <Skeleton height={MIN_TOUCH_TARGET} />
              </View>
              <View style={{ flex: 1 }}>
                <Skeleton height={MIN_TOUCH_TARGET} />
              </View>
            </View>
          </View>
        ))}
        <View style={{ gap: spacing.xs }}>
          {DOWNRANK_SKELETON_HINT_WIDTHS.map((width) => (
            <Skeleton key={width} height={fontSize.sm} testID={DOWNRANK_TEST_IDS.hintLine} width={width} />
          ))}
        </View>
      </View>
      <View style={{ gap: spacing.md }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }} testID={DOWNRANK_TEST_IDS.heading}>
          <Skeleton height={DOWNRANK_FAMILY_ICON_SIZE} width={DOWNRANK_FAMILY_ICON_SIZE} />
          <View style={{ flex: 1 }}>
            <Skeleton height={fontSize.lg} width="55%" />
          </View>
        </View>
        {Array.from({ length: DOWNRANK_SKELETON_CARDS }, (_, index) => (
          <View key={index} style={card} testID={DOWNRANK_TEST_IDS.card}>
            <Skeleton height={fontSize.md} width="25%" />
            <Skeleton height={fontSize.sm} width="55%" />
            <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: spacing.sm }}>
              {Array.from({ length: DOWNRANK_SKELETON_FIGURES }, (_unused, at) => (
                <View key={at} style={{ width: "50%", gap: spacing.xs }}>
                  <Skeleton height={fontSize.xs} width="60%" />
                  <Skeleton height={fontSize.lg} width="40%" />
                </View>
              ))}
            </View>
            <View style={{ gap: spacing.xs }}>
              {DOWNRANK_SKELETON_DETAIL_WIDTHS.map((width) => (
                <Skeleton key={width} height={fontSize.sm} testID={DOWNRANK_TEST_IDS.detailLine} width={width} />
              ))}
            </View>
          </View>
        ))}
      </View>
      <View style={{ minHeight: MIN_TOUCH_TARGET, justifyContent: "center", borderTopWidth: 1, borderColor: colors.border }} testID={DOWNRANK_TEST_IDS.formula}>
        <Skeleton height={fontSize.md} width="45%" />
      </View>
    </LoadingRegion>
  );
}
