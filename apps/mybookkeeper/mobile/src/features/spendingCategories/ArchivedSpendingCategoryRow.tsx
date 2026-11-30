import { ClampedText, LoadingButton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { restoreCategoryLabel, SPENDING_CATEGORY_MESSAGES as MESSAGES } from "../../constants/spendingCategories";
import type { ArchivedSpendingCategoryRowProps } from "../../types/ArchivedSpendingCategoryRowProps";
import { useSpendingCategoryActions } from "./useSpendingCategoryActions";

/** An archived category, shown under the "Archived" heading, with Restore for someone who can write. */
export default function ArchivedSpendingCategoryRow({ category, canWrite }: ArchivedSpendingCategoryRowProps) {
  const { colors, spacing, fontSize } = useTheme();
  const { restore, isRestoring } = useSpendingCategoryActions(category);

  return (
    <View style={{ gap: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border, paddingHorizontal: spacing.lg, paddingVertical: spacing.md }}>
      <ClampedText numberOfLines={2} style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>
        {category.name}
      </ClampedText>
      {canWrite ? (
        <View style={{ flexDirection: "row" }}>
          <LoadingButton
            accessibilityLabel={restoreCategoryLabel(category.name)}
            isLoading={isRestoring}
            loadingText={MESSAGES.restoring}
            onPress={() => void restore()}
            variant="secondary"
          >
            {MESSAGES.restore}
          </LoadingButton>
        </View>
      ) : null}
    </View>
  );
}
