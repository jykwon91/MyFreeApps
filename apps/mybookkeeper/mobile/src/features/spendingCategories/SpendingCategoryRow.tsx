import { Chip, ClampedText, LoadingButton, useTheme } from "@platform/mobile";
import { useState } from "react";
import { View } from "react-native";
import { archiveCategoryLabel, renameCategoryLabel, SPENDING_CATEGORY_MESSAGES as MESSAGES } from "../../constants/spendingCategories";
import type { SpendingCategoryRowProps } from "../../types/SpendingCategoryRowProps";
import { canArchive } from "./spendingCategoryDisplay";
import SpendingCategoryRenameForm from "./SpendingCategoryRenameForm";
import { useSpendingCategoryActions } from "./useSpendingCategoryActions";

/** A live category: its name and, for someone who can write, Rename and (unless it's built in) Archive. */
export default function SpendingCategoryRow({ category, canWrite }: SpendingCategoryRowProps) {
  const { colors, spacing, fontSize } = useTheme();
  const [isEditing, setIsEditing] = useState(false);
  const { rename, archive, isRenaming, isArchiving } = useSpendingCategoryActions(category);

  return (
    <View style={{ gap: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border, paddingHorizontal: spacing.lg, paddingVertical: spacing.md }}>
      {isEditing ? (
        <SpendingCategoryRenameForm initialName={category.name} isSaving={isRenaming} onCancel={() => setIsEditing(false)} onSave={rename} />
      ) : (
        <>
          <ClampedText numberOfLines={2} style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
            {category.name}
          </ClampedText>
          {category.is_default ? <Chip label={MESSAGES.builtIn} /> : null}
          {canWrite ? (
            <View style={{ flexDirection: "row", gap: spacing.md }}>
              <LoadingButton accessibilityLabel={renameCategoryLabel(category.name)} onPress={() => setIsEditing(true)} variant="secondary">
                {MESSAGES.rename}
              </LoadingButton>
              {canArchive(category) ? (
                <LoadingButton
                  accessibilityLabel={archiveCategoryLabel(category.name)}
                  isLoading={isArchiving}
                  loadingText={MESSAGES.archiving}
                  onPress={() => void archive()}
                  variant="secondary"
                >
                  {MESSAGES.archive}
                </LoadingButton>
              ) : null}
            </View>
          ) : null}
        </>
      )}
    </View>
  );
}
