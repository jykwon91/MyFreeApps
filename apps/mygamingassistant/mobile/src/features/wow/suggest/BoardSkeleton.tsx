import { SUGGEST_UI } from "@mygamingassistant/api-client/wow/data/featureRequests/suggestUiCopy";
import { BOARD_SKELETON_CARDS } from "@mygamingassistant/api-client/wow/data/featureRequests/featureRequestBoard";
import { LoadingRegion, MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { SUGGEST_TEST_IDS } from "../../../constants/wowSuggest";

/** The status and area pickers, each with a label above. */
const LABELLED_FIELDS = 2;

/**
 * The board while it first loads: the filters and four cards with the same rows as a loaded card (chips, title, story,
 * count and "Me too"), so nothing jumps when the stories arrive.
 */
export default function BoardSkeleton() {
  const { colors, spacing, radius, fontSize } = useTheme();
  const box = { gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card };
  return (
    <LoadingRegion label={SUGGEST_UI.loadingIdeas} style={{ gap: spacing.md }}>
      <View style={{ gap: spacing.sm }} testID={SUGGEST_TEST_IDS.skeletonFilters}>
        {Array.from({ length: LABELLED_FIELDS }, (_, field) => (
          <View key={field} style={{ gap: spacing.xs }}>
            <Skeleton height={fontSize.xs} width="25%" />
            <Skeleton height={MIN_TOUCH_TARGET} />
          </View>
        ))}
        <Skeleton height={MIN_TOUCH_TARGET} />
      </View>
      {Array.from({ length: BOARD_SKELETON_CARDS }, (_, card) => (
        <View key={card} style={box} testID={SUGGEST_TEST_IDS.skeletonCard}>
          <Skeleton height={fontSize.sm} width="50%" />
          <Skeleton height={fontSize.md} width="75%" />
          <Skeleton height={fontSize.sm} width="100%" />
          <Skeleton height={fontSize.sm} width="85%" />
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <Skeleton height={fontSize.sm} width="35%" />
            <Skeleton height={MIN_TOUCH_TARGET} width="30%" />
          </View>
        </View>
      ))}
    </LoadingRegion>
  );
}
