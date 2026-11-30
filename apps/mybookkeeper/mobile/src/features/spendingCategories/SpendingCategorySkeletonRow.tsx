import { MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import {
  SPENDING_CATEGORY_SKELETON_ARCHIVE_WIDTH,
  SPENDING_CATEGORY_SKELETON_NAME_HEIGHT,
  SPENDING_CATEGORY_SKELETON_RENAME_WIDTH,
} from "../../constants/spendingCategories";
import type { SpendingCategorySkeletonProps } from "../../types/SpendingCategorySkeletonProps";

/** Mirrors a row: the name, then (for someone who can write) its two buttons side by side. */
export default function SpendingCategorySkeletonRow({ canWrite }: SpendingCategorySkeletonProps) {
  const { colors, spacing } = useTheme();
  return (
    <View style={{ gap: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border, paddingHorizontal: spacing.lg, paddingVertical: spacing.md }}>
      <Skeleton height={SPENDING_CATEGORY_SKELETON_NAME_HEIGHT} width="50%" />
      {canWrite ? (
        <View style={{ flexDirection: "row", gap: spacing.md }} testID="spending-category-skeleton-buttons">
          <Skeleton height={MIN_TOUCH_TARGET} width={SPENDING_CATEGORY_SKELETON_RENAME_WIDTH} />
          <Skeleton height={MIN_TOUCH_TARGET} width={SPENDING_CATEGORY_SKELETON_ARCHIVE_WIDTH} />
        </View>
      ) : null}
    </View>
  );
}
