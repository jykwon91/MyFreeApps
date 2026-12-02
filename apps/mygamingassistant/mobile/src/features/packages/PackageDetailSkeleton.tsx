import { LoadingRegion, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { PACKAGE_LINEUP_SKELETON_ROWS, PACKAGES_MESSAGES } from "../../constants/packages";
import PackageLineupSkeletonRow from "./PackageLineupSkeletonRow";

/** Stands in for a package: its details line, then its lineup rows. */
export default function PackageDetailSkeleton() {
  const { spacing, fontSize } = useTheme();
  return (
    <LoadingRegion label={PACKAGES_MESSAGES.detailLoading} style={{ gap: spacing.md, padding: spacing.lg }}>
      <Skeleton height={fontSize.sm} width="50%" />
      <View style={{ gap: spacing.md }}>
        {Array.from({ length: PACKAGE_LINEUP_SKELETON_ROWS }, (_, index) => (
          <PackageLineupSkeletonRow key={index} />
        ))}
      </View>
    </LoadingRegion>
  );
}
