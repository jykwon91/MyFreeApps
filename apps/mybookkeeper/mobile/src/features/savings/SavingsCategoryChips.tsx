import { SAVINGS_CATEGORY_LABELS, SAVINGS_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/savingsMessages";
import type { SavingsCategory } from "@mybookkeeper/api-client/types/savings/savings-category";
import { ChipButton, SEGMENT_GROUP_ROLE, useTheme } from "@platform/mobile";
import { View } from "react-native";

interface SavingsCategoryChipsProps {
  /** The categories that have an idea. */
  categories: readonly SavingsCategory[];
  /** The one shown; null is every category. */
  value: SavingsCategory | null;
  onChange: (next: SavingsCategory | null) => void;
}

/** "All" and a chip for each category with an idea, wrapping onto more lines rather than sliding sideways. */
export default function SavingsCategoryChips({ categories, value, onChange }: SavingsCategoryChipsProps) {
  const { spacing } = useTheme();
  return (
    <View accessibilityLabel={MSG.filterLabel} accessibilityRole={SEGMENT_GROUP_ROLE.radio} style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }} testID="savings-filter">
      <ChipButton isChecked={value === null} isSingleChoice label={MSG.allCategories} onPress={() => onChange(null)} />
      {categories.map((category) => (
        <ChipButton
          accessibilityLabel={`${MSG.filterLabel}: ${SAVINGS_CATEGORY_LABELS[category]}`}
          isChecked={value === category}
          isSingleChoice
          key={category}
          label={SAVINGS_CATEGORY_LABELS[category]}
          onPress={() => onChange(category)}
        />
      ))}
    </View>
  );
}
