import { FOLLOW_UP_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/followUpMessages";
import { ChipButton, OptionSheet, PickerField, useLargeText, useTheme } from "@platform/mobile";
import { useState } from "react";
import { View } from "react-native";
import type { PeopleFilterBarProps } from "../../types/PeopleFilterBarProps";

/** Seven filters, each with its count: chips at the usual text size, and one field opening a list at a large one, where seven chips would fill the screen. */
export default function PeopleFilterBar({ options, value, onChange }: PeopleFilterBarProps) {
  const { spacing } = useTheme();
  const isLargeText = useLargeText();
  const [isChoosing, setIsChoosing] = useState(false);

  if (isLargeText) {
    const selected = options.find((option) => option.value === value);
    return (
      <>
        <PickerField label={MESSAGES.filtersLabel} onPress={() => setIsChoosing(true)} valueLabel={selected?.label ?? ""} />
        <OptionSheet
          isOpen={isChoosing}
          onClose={() => setIsChoosing(false)}
          onSelect={(next) => {
            setIsChoosing(false);
            onChange(next);
          }}
          options={options}
          title={MESSAGES.filtersLabel}
          value={value}
        />
      </>
    );
  }

  return (
    <View accessibilityLabel={MESSAGES.filtersLabel} accessibilityRole="radiogroup" style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
      {options.map((option) => (
        <ChipButton isChecked={option.value === value} isSingleChoice key={option.value} label={option.label} onPress={() => onChange(option.value)} />
      ))}
    </View>
  );
}
