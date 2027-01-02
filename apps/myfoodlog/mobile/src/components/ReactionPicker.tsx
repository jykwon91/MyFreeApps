import { ChipButton, useTheme } from "@platform/mobile";
import type { Reaction } from "@myfoodlog/api-client/types/reaction";
import { View } from "react-native";
import { REACTION_CHOICES } from "../constants/logVisit";

interface ReactionPickerProps {
  value: Reaction | null;
  onChange: (reaction: Reaction | null) => void;
  /** Gives each chip its own testID, for the device tester. */
  testId: (value: string) => string;
  /** The group's accessibility label. */
  label: string;
}

/** Loved, fine or skip: tapping the one picked clears it. */
export default function ReactionPicker({ value, onChange, testId, label }: ReactionPickerProps) {
  const { spacing } = useTheme();
  return (
    <View accessibilityLabel={label} accessibilityRole="radiogroup" style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
      {REACTION_CHOICES.map((choice) => (
        <View key={choice.value} testID={testId(choice.value)}>
          <ChipButton isChecked={value === choice.value} isSingleChoice label={choice.label} onPress={() => onChange(value === choice.value ? null : choice.value)} />
        </View>
      ))}
    </View>
  );
}
