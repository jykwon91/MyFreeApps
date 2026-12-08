import { ChipButton, SEGMENT_GROUP_ROLE, useTheme } from "@platform/mobile";
import { ScrollView } from "react-native";
import { LIBRARY_MESSAGES, LIBRARY_TEST_IDS } from "../../../constants/wowLibrary";

interface LibraryLevelChipsProps {
  levels: readonly { itemLevel: number; count: number }[];
  /** The item level shown; null = every level. */
  value: number | null;
  onChange: (itemLevel: number | null) => void;
}

/** "Every level" or one item level, each chip with how many books it holds, in one row that slides sideways. */
export default function LibraryLevelChips({ levels, value, onChange }: LibraryLevelChipsProps) {
  const { spacing } = useTheme();
  return (
    <ScrollView
      accessibilityLabel={LIBRARY_MESSAGES.levelLegend}
      accessibilityRole={SEGMENT_GROUP_ROLE.radio}
      contentContainerStyle={{ gap: spacing.sm, paddingHorizontal: spacing.lg }}
      horizontal
      keyboardShouldPersistTaps="handled"
      showsHorizontalScrollIndicator={false}
      testID={LIBRARY_TEST_IDS.levels}
    >
      <ChipButton isChecked={value === null} isSingleChoice label={LIBRARY_MESSAGES.everyLevel} onPress={() => onChange(null)} />
      {levels.map(({ itemLevel, count }) => (
        <ChipButton
          accessibilityLabel={`${LIBRARY_MESSAGES.level(itemLevel)}, ${count}`}
          isChecked={value === itemLevel}
          isSingleChoice
          key={itemLevel}
          label={`${LIBRARY_MESSAGES.level(itemLevel)} (${count})`}
          onPress={() => onChange(value === itemLevel ? null : itemLevel)}
        />
      ))}
    </ScrollView>
  );
}
