import { ChipButton, SEGMENT_GROUP_ROLE, useTheme } from "@platform/mobile";
import type { ReactNode } from "react";
import { Text, View } from "react-native";
import type { FilterChipOption } from "../../types/FilterChipOption";

interface FilterChipRowProps {
  label: string;
  /** A chip with `disabled` set is dimmed and can't be pressed. */
  options: readonly FilterChipOption[];
  selected: readonly string[];
  onToggle: (value: string) => void;
  /** A muted line under the chips, such as what to do before there is anything to pick. */
  hint?: string;
  /** A small picture on each chip. */
  renderIcon?: (value: string) => ReactNode;
  /** Exactly one is picked: the chips read as radio buttons in a group named by the label. */
  single?: boolean;
}

/** A labelled group of chips that wraps onto more lines, so none is hidden off the edge. Each is a switch for one value. */
export default function FilterChipRow({ label, options, selected, onToggle, hint, renderIcon, single = false }: FilterChipRowProps) {
  const { colors, spacing, fontSize } = useTheme();
  if (options.length === 0 && !hint) return null;
  return (
    <View style={{ gap: spacing.sm }}>
      <Text accessibilityRole="header" style={{ fontSize: fontSize.sm, fontWeight: "600", color: colors.mutedForeground }}>
        {label}
      </Text>
      <View
        accessibilityLabel={single ? label : undefined}
        accessibilityRole={single ? SEGMENT_GROUP_ROLE.radio : undefined}
        style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}
      >
        {options.map((option) => (
          <ChipButton
            accessibilityLabel={`${label}: ${option.label}`}
            disabled={option.disabled}
            icon={renderIcon?.(option.value)}
            isChecked={selected.includes(option.value)}
            isSingleChoice={single}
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
