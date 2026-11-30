import { LoadingRegion, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { SPENDING_CATEGORY_MESSAGES, SPENDING_CATEGORY_SKELETON_ROWS } from "../../constants/spendingCategories";
import type { SpendingCategorySkeletonProps } from "../../types/SpendingCategorySkeletonProps";
import SpendingCategorySkeletonRow from "./SpendingCategorySkeletonRow";

const LABEL_HEIGHT = 14;
const FIELD_HEIGHT = 44;

/** Mirrors the loaded screen: the add form (for someone who can write), then the rows. */
export default function SpendingCategoriesSkeleton({ canWrite }: SpendingCategorySkeletonProps) {
  const { spacing } = useTheme();
  return (
    <LoadingRegion label={SPENDING_CATEGORY_MESSAGES.loadingList} testID="spending-categories-skeleton">
      {canWrite ? (
        <View style={{ gap: spacing.md, paddingHorizontal: spacing.lg, paddingBottom: spacing.md }} testID="spending-categories-skeleton-add">
          <Skeleton height={LABEL_HEIGHT} width="35%" />
          <Skeleton height={FIELD_HEIGHT} width="100%" />
          <Skeleton height={FIELD_HEIGHT} width="100%" />
        </View>
      ) : null}
      {SPENDING_CATEGORY_SKELETON_ROWS.map((row) => (
        <SpendingCategorySkeletonRow canWrite={canWrite} key={row} />
      ))}
    </LoadingRegion>
  );
}
