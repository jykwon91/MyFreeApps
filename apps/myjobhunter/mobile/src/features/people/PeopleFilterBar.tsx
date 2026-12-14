import { FOLLOW_UP_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/followUpMessages";
import { ChipButton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import type { PeopleFilterBarProps } from "../../types/PeopleFilterBarProps";

export default function PeopleFilterBar({ options, value, onChange }: PeopleFilterBarProps) {
  const { spacing } = useTheme();
  return (
    <View accessibilityLabel={MESSAGES.filtersLabel} accessibilityRole="radiogroup" style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
      {options.map((option) => (
        <ChipButton isChecked={option.value === value} isSingleChoice key={option.value} label={option.label} onPress={() => onChange(option.value)} />
      ))}
    </View>
  );
}
