import { ChipButton, SEGMENT_GROUP_ROLE, useTheme } from "@platform/mobile";
import { ScrollView } from "react-native";

interface GuildHelpChipGroupProps<T extends string> {
  /** Names the group for a screen reader. */
  groupLabel: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onPick: (value: T) => void;
  /** What a screen reader says for one chip, so it carries what the group is about ("Match type All"). */
  chipLabel: (label: string) => string;
  testID?: string;
}

/** A row of single-choice chips that slides sideways when they don't fit (large text), one picked. */
export default function GuildHelpChipGroup<T extends string>({ groupLabel, options, value, onPick, chipLabel, testID }: GuildHelpChipGroupProps<T>) {
  const { spacing } = useTheme();
  return (
    <ScrollView accessibilityLabel={groupLabel} accessibilityRole={SEGMENT_GROUP_ROLE.radio} contentContainerStyle={{ gap: spacing.sm, paddingHorizontal: spacing.lg }} horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -spacing.lg }} testID={testID}>
      {options.map((option) => (
        <ChipButton accessibilityLabel={chipLabel(option.label)} isChecked={value === option.value} isSingleChoice key={option.value} label={option.label} onPress={() => onPick(option.value)} />
      ))}
    </ScrollView>
  );
}
