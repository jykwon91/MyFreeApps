import { Chip, ClampedText, LoadingButton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { archiveCategoryLabel, renameCategoryLabel, SPENDING_CATEGORY_MESSAGES as MESSAGES } from "../../constants/spendingCategories";
import type { SpendingCategoryRowProps } from "../../types/SpendingCategoryRowProps";
import { canArchive } from "./spendingCategoryDisplay";
import SpendingCategoryRenameForm from "./SpendingCategoryRenameForm";
import { useSpendingCategoryActions } from "./useSpendingCategoryActions";

/** A live category: its name and, for someone who can write, Rename and (unless it's built in) Archive. */
export default function SpendingCategoryRow({ category, canWrite, isEditing, onStartEditing, onStopEditing }: SpendingCategoryRowProps) {
  const { colors, spacing, fontSize } = useTheme();
  const { rename, archive, isRenaming, isArchiving } = useSpendingCategoryActions(category);

  return (
    <View style={{ gap: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border, paddingHorizontal: spacing.lg, paddingVertical: spacing.md }}>
      {isEditing ? (
        <SpendingCategoryRenameForm initialName={category.name} isSaving={isRenaming} onCancel={onStopEditing} onSave={rename} />
      ) : (
        <>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
            <ClampedText numberOfLines={2} style={{ flexShrink: 1, fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
              {category.name}
            </ClampedText>
            {category.is_default ? <Chip label={MESSAGES.builtIn} /> : null}
          </View>
          {canWrite ? (
            <View style={{ flexDirection: "row", gap: spacing.md }}>
              <LoadingButton accessibilityLabel={renameCategoryLabel(category.name)} disabled={isArchiving} onPress={onStartEditing} variant="secondary">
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
