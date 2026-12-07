import { LoadingRegion, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { CHANGE_ICON_SIZE, CHANGE_MESSAGES, CHANGE_SKELETON_CARDS, CHANGES_TEST_IDS } from "../../../constants/wowChanges";

/** Stands in for the cards: each with an icon, a name, chips, a summary and two lines of old and new. */
export default function ChangesListSkeleton() {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <LoadingRegion label={CHANGE_MESSAGES.loading} style={{ gap: spacing.md }}>
      {Array.from({ length: CHANGE_SKELETON_CARDS }, (_, index) => (
        <View
          key={index}
          style={{ gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }}
          testID={CHANGES_TEST_IDS.card}
        >
          <View style={{ flexDirection: "row", gap: spacing.sm }}>
            <Skeleton height={CHANGE_ICON_SIZE} width={CHANGE_ICON_SIZE} />
            <View style={{ flex: 1, gap: spacing.xs }}>
              <Skeleton height={fontSize.md} width="55%" />
              <Skeleton height={fontSize.sm} width="35%" />
            </View>
          </View>
          <Skeleton height={fontSize.md} width="80%" />
          <Skeleton height={fontSize.sm} width="100%" />
          <Skeleton height={fontSize.sm} width="100%" />
        </View>
      ))}
    </LoadingRegion>
  );
}
