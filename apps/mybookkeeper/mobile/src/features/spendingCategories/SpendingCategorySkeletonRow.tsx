import { Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import type { SpendingCategorySkeletonProps } from "../../types/SpendingCategorySkeletonProps";

const BUTTON_HEIGHT = 44;
const RENAME_WIDTH = 88;
const ARCHIVE_WIDTH = 96;

/** Mirrors a row: the name, then (for someone who can write) its two buttons side by side. */
export default function SpendingCategorySkeletonRow({ canWrite }: SpendingCategorySkeletonProps) {
  const { colors, spacing } = useTheme();
  return (
    <View style={{ gap: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border, paddingHorizontal: spacing.lg, paddingVertical: spacing.md }}>
      <Skeleton height={20} width="50%" />
      {canWrite ? (
        <View style={{ flexDirection: "row", gap: spacing.md }} testID="spending-category-skeleton-buttons">
          <Skeleton height={BUTTON_HEIGHT} width={RENAME_WIDTH} />
          <Skeleton height={BUTTON_HEIGHT} width={ARCHIVE_WIDTH} />
        </View>
      ) : null}
    </View>
  );
}
