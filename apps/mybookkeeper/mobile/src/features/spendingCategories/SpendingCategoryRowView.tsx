import { Chip, ClampedText, LoadingButton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { archiveCategoryLabel, renameCategoryLabel, SPENDING_CATEGORY_MESSAGES as MESSAGES } from "../../constants/spendingCategories";
import type { SpendingCategoryRowViewProps } from "../../types/SpendingCategoryRowViewProps";
import { canArchive } from "./spendingCategoryDisplay";

/** A live category's name and, for someone who can write, Rename and (unless it's built in) Archive. */
export default function SpendingCategoryRowView({ category, canWrite, isArchiving, onRename, onArchive }: SpendingCategoryRowViewProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <ClampedText numberOfLines={2} style={{ flexShrink: 1, fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>
          {category.name}
        </ClampedText>
        {category.is_default ? <Chip label={MESSAGES.builtIn} /> : null}
      </View>
      {canWrite ? (
        <View style={{ flexDirection: "row", gap: spacing.md }}>
          <LoadingButton accessibilityLabel={renameCategoryLabel(category.name)} disabled={isArchiving} onPress={onRename} variant="secondary">
            {MESSAGES.rename}
          </LoadingButton>
          {canArchive(category) ? (
            <LoadingButton
              accessibilityLabel={archiveCategoryLabel(category.name)}
              isLoading={isArchiving}
              loadingText={MESSAGES.archiving}
              onPress={onArchive}
              variant="secondary"
            >
              {MESSAGES.archive}
            </LoadingButton>
          ) : null}
        </View>
      ) : null}
    </>
  );
}
