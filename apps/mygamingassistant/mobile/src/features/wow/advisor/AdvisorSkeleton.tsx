import { LoadingRegion, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { ADVISOR_CARD_ICON_SIZE, ADVISOR_FLAGS_SHOWN, ADVISOR_MESSAGES, ADVISOR_TEST_IDS } from "../../../constants/wowAdvisor";

/** Mirrors the loaded screen: the freshness panel, then a group heading and its cards, each drawn as tall as a loaded one. */
export default function AdvisorSkeleton() {
  const { colors, spacing, radius, fontSize } = useTheme();
  const box = { gap: spacing.md, padding: spacing.lg, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card } as const;
  return (
    <LoadingRegion label={ADVISOR_MESSAGES.loading} style={{ gap: spacing.lg }} testID={ADVISOR_TEST_IDS.skeleton}>
      <View style={{ ...box, gap: spacing.xs }} testID={ADVISOR_TEST_IDS.skeletonFreshness}>
        <Skeleton height={fontSize.md} width="70%" />
        <Skeleton height={fontSize.md} width="55%" />
        <Skeleton height={fontSize.md} width="55%" />
        <Skeleton height={fontSize.md} width="45%" />
      </View>
      <View style={{ gap: spacing.md }}>
        <Skeleton height={fontSize.xl} width="55%" />
        {Array.from({ length: ADVISOR_FLAGS_SHOWN }, (_, index) => (
          <View key={index} style={box} testID={ADVISOR_TEST_IDS.skeletonCard}>
            <View style={{ flexDirection: "row", gap: spacing.md }}>
              <Skeleton height={ADVISOR_CARD_ICON_SIZE} width={ADVISOR_CARD_ICON_SIZE} />
              <View style={{ flex: 1, justifyContent: "center" }}>
                <Skeleton height={fontSize.lg} width="75%" />
              </View>
            </View>
            <Skeleton height={fontSize.md} width="100%" />
            <Skeleton height={fontSize.md} width="85%" />
            <Skeleton height={fontSize.md} width="40%" />
          </View>
        ))}
      </View>
    </LoadingRegion>
  );
}
