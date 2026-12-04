import type { ChipOption } from "@mygamingassistant/api-client/types/chipOption";
import { ChipButton, useTheme } from "@platform/mobile";
import type { ReactNode } from "react";
import { Text, View } from "react-native";

interface FilterChipRowProps {
  label: string;
  options: readonly ChipOption[];
  selected: readonly string[];
  onToggle: (value: string) => void;
  /** A muted line under the chips, such as what to do before there is anything to pick. */
  hint?: string;
  /** A small picture on each chip. */
  renderIcon?: (value: string) => ReactNode;
}

/** A labelled group of chips that wraps onto more lines, so none is hidden off the edge. Each is a switch for one value. */
export default function FilterChipRow({ label, options, selected, onToggle, hint, renderIcon }: FilterChipRowProps) {
  const { colors, spacing, fontSize } = useTheme();
  if (options.length === 0 && !hint) return null;
  return (
    <View style={{ gap: spacing.sm }}>
      <Text accessibilityRole="header" style={{ fontSize: fontSize.sm, fontWeight: "600", color: colors.mutedForeground }}>
        {label}
      </Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        {options.map((option) => (
          <ChipButton
            accessibilityLabel={`${label}: ${option.label}`}
            icon={renderIcon?.(option.value)}
            isChecked={selected.includes(option.value)}
            key={option.value}
            label={option.label}
            onPress={() => onToggle(option.value)}
          />
        ))}
      </View>
      {hint ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{hint}</Text> : null}
    </View>
  );
}
