import { LoadingRegion, Skeleton, TextLineSkeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";

const CARDS = 3;

/** Stands in for the recent visits while they load: the same cards, with the same lines. */
export default function RecentVisitsSkeleton() {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <LoadingRegion style={{ gap: spacing.md }}>
      {Array.from({ length: CARDS }, (_unused, index) => (
        <View key={index} style={{ gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border }}>
          <TextLineSkeleton fontSize={fontSize.lg} fontWeight="600" width="60%" />
          <TextLineSkeleton fontSize={fontSize.sm} width="40%" />
          <TextLineSkeleton fontSize={fontSize.md} width="80%" />
          <Skeleton height={96} width={96} />
        </View>
      ))}
    </LoadingRegion>
  );
}
