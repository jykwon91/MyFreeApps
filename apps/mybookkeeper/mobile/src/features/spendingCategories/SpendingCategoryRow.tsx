import { useTheme } from "@platform/mobile";
import { View } from "react-native";
import type { SpendingCategoryRowProps } from "../../types/SpendingCategoryRowProps";
import SpendingCategoryRenameForm from "./SpendingCategoryRenameForm";
import SpendingCategoryRowView from "./SpendingCategoryRowView";
import { useSpendingCategoryActions } from "./useSpendingCategoryActions";

/** A live category: its name and buttons, or its rename field while it's being renamed. */
export default function SpendingCategoryRow({ category, canWrite, isEditing, onStartEditing, onStopEditing }: SpendingCategoryRowProps) {
  const { colors, spacing } = useTheme();
  const { rename, archive, isRenaming, isArchiving } = useSpendingCategoryActions(category);

  return (
    <View style={{ gap: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border, paddingHorizontal: spacing.lg, paddingVertical: spacing.md }}>
      {isEditing ? (
        <SpendingCategoryRenameForm initialName={category.name} isSaving={isRenaming} onCancel={onStopEditing} onSave={rename} />
      ) : (
        <SpendingCategoryRowView
          canWrite={canWrite}
          category={category}
          isArchiving={isArchiving}
          onArchive={() => void archive()}
          onRename={onStartEditing}
        />
      )}
    </View>
  );
}
