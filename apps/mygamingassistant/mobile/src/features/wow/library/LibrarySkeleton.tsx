import { LoadingRegion, MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { LIBRARY_SKELETON_ROWS } from "@mygamingassistant/api-client/wow/data/library/libraryConfig";
import { View } from "react-native";
import { LIBRARY_ICON_SIZE, LIBRARY_MESSAGES, LIBRARY_SKELETON_CARDS, LIBRARY_TEST_IDS } from "../../../constants/wowLibrary";

/** Stands in for the page: the rewards card, the library cards, the search, the level chips, a count, then book cards. */
export default function LibrarySkeleton() {
  const { colors, spacing, radius, fontSize } = useTheme();
  const box = { gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card };
  return (
    <LoadingRegion label={LIBRARY_MESSAGES.loading} style={{ gap: spacing.md }}>
      <View style={box} testID={LIBRARY_TEST_IDS.rewards}>
        <Skeleton height={fontSize.lg} width="45%" />
        <Skeleton height={fontSize.md} width="85%" />
        <Skeleton height={MIN_TOUCH_TARGET} width="70%" />
      </View>
      <View style={box} testID={LIBRARY_TEST_IDS.cards}>
        <Skeleton height={fontSize.lg} width="35%" />
        {Array.from({ length: LIBRARY_SKELETON_CARDS }, (_, index) => (
          <View key={index} style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }} testID={LIBRARY_TEST_IDS.card}>
            <Skeleton height={LIBRARY_ICON_SIZE} width={LIBRARY_ICON_SIZE} />
            <Skeleton height={fontSize.md} width="55%" />
          </View>
        ))}
      </View>
      <Skeleton height={fontSize.lg} width="25%" />
      <View testID={LIBRARY_TEST_IDS.search}>
        <Skeleton height={MIN_TOUCH_TARGET} />
      </View>
      <View style={{ flexDirection: "row", gap: spacing.sm }} testID={LIBRARY_TEST_IDS.levels}>
        <Skeleton height={MIN_TOUCH_TARGET} width="30%" />
        <Skeleton height={MIN_TOUCH_TARGET} width="30%" />
      </View>
      <View style={{ minHeight: MIN_TOUCH_TARGET, justifyContent: "center" }} testID={LIBRARY_TEST_IDS.hideFound}>
        <Skeleton height={fontSize.md} width="35%" />
      </View>
      <View testID={LIBRARY_TEST_IDS.count}>
        <Skeleton height={fontSize.sm} width="40%" />
      </View>
      {Array.from({ length: LIBRARY_SKELETON_ROWS }, (_, index) => (
        <View key={index} style={box} testID={LIBRARY_TEST_IDS.book}>
          <View style={{ flexDirection: "row", gap: spacing.sm }}>
            <Skeleton height={LIBRARY_ICON_SIZE} width={LIBRARY_ICON_SIZE} />
            <View style={{ flex: 1, gap: spacing.xs }}>
              <Skeleton height={MIN_TOUCH_TARGET} width="60%" />
              <Skeleton height={fontSize.sm} width="40%" />
            </View>
          </View>
          <Skeleton height={fontSize.md} width="100%" />
          <View testID={LIBRARY_TEST_IDS.found}>
            <Skeleton height={MIN_TOUCH_TARGET} width="35%" />
          </View>
        </View>
      ))}
    </LoadingRegion>
  );
}
