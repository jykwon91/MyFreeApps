import { LoadingRegion, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { PACKAGE_SKELETON_CARDS, PACKAGES_MESSAGES } from "../../constants/packages";

/** Stands in for the package list: a card each with its name and its game, side and lineup count. */
export default function PackagesSkeleton() {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <LoadingRegion label={PACKAGES_MESSAGES.loading} style={{ gap: spacing.md }}>
      {Array.from({ length: PACKAGE_SKELETON_CARDS }, (_, index) => (
        <View
          key={index}
          style={{ padding: spacing.lg, gap: spacing.sm, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }}
        >
          <Skeleton height={fontSize.lg} width="55%" />
          <Skeleton height={fontSize.sm} width="40%" />
        </View>
      ))}
    </LoadingRegion>
  );
}
