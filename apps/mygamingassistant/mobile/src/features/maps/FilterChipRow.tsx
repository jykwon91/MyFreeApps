import { ChipButton, useTheme } from "@platform/mobile";
import { ScrollView, Text, View } from "react-native";
import type { UtilityOption } from "../../types/UtilityOption";

interface FilterChipRowProps {
  label: string;
  options: readonly UtilityOption[];
  selected: readonly string[];
  onToggle: (value: string) => void;
}

/** A labelled row of chips that scrolls sideways, each a switch for one value. */
export default function FilterChipRow({ label, options, selected, onToggle }: FilterChipRowProps) {
  const { colors, spacing, fontSize } = useTheme();
  if (options.length === 0) return null;
  return (
    <View style={{ gap: spacing.xs }}>
      <Text accessibilityRole="header" style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>
        {label}
      </Text>
      <ScrollView contentContainerStyle={{ gap: spacing.sm }} horizontal showsHorizontalScrollIndicator={false}>
        {options.map((option) => (
          <ChipButton isChecked={selected.includes(option.value)} key={option.value} label={option.label} onPress={() => onToggle(option.value)} />
        ))}
      </ScrollView>
    </View>
  );
}
