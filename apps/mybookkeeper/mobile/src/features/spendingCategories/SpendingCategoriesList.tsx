import { EmptyState, useTheme } from "@platform/mobile";
import { useState } from "react";
import { Text, View } from "react-native";
import { SPENDING_CATEGORY_MESSAGES as MESSAGES } from "../../constants/spendingCategories";
import type { SpendingCategoriesListProps } from "../../types/SpendingCategoriesListProps";
import ArchivedSpendingCategoryRow from "./ArchivedSpendingCategoryRow";
import { splitCategories } from "./spendingCategoryDisplay";
import SpendingCategoryRow from "./SpendingCategoryRow";

/** The loaded categories: live ones, then archived ones under their own heading, or an empty state when there are none. */
export default function SpendingCategoriesList({ items, canWrite }: SpendingCategoriesListProps) {
  const { colors, spacing, fontSize } = useTheme();
  const [editingId, setEditingId] = useState<string | null>(null);
  const { live, archived } = splitCategories(items);
  if (items.length === 0) {
    return <EmptyState body={canWrite ? MESSAGES.noneBody : MESSAGES.noneViewOnlyBody} heading={MESSAGES.noneHeading} />;
  }
  return (
    <View testID="spending-categories-list">
      {live.map((category) => (
        <SpendingCategoryRow
          canWrite={canWrite}
          category={category}
          isEditing={editingId === category.id}
          key={category.id}
          onStartEditing={() => setEditingId(category.id)}
          onStopEditing={() => setEditingId((current) => (current === category.id ? null : current))}
        />
      ))}
      {archived.length > 0 ? (
        <>
          <Text
            accessibilityRole="header"
            style={{ color: colors.mutedForeground, fontSize: fontSize.sm, fontWeight: "700", paddingHorizontal: spacing.lg, paddingVertical: spacing.sm }}
          >
            {MESSAGES.archived}
          </Text>
          {archived.map((category) => (
            <ArchivedSpendingCategoryRow canWrite={canWrite} category={category} key={category.id} />
          ))}
        </>
      ) : null}
    </View>
  );
}
