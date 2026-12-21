import { useState } from "react";
import { Pressable, Text, View, type TextLayoutEvent } from "react-native";
import { DISABLED_OPACITY } from "../constants/disabledOpacity";
import { SEGMENT_GROUP_ROLE, SEGMENT_ROLE } from "../constants/segmentRole";
import { useLargeText } from "../hooks/useLargeText";
import { MIN_TOUCH_TARGET } from "../theme/touchTarget";
import { useTheme } from "../theme/useTheme";
import type { SegmentedControlProps } from "../types/SegmentedControlProps";

/** A line that ends without a space before the next one broke inside a word. */
function breaksMidWord(event: TextLayoutEvent): boolean {
  return event.nativeEvent.lines.slice(0, -1).some((line) => !/\s$/.test(line.text));
}

/**
 * Segments side by side, each as wide as the others. When a label can't fit its share without breaking inside a word
 * (a long tree name at 375 pt, or any label at a large text size), they stack one to a row instead, which gives each the full width.
 */
export default function SegmentedControl<Value extends string>({
  segments,
  value,
  onChange,
  accessibilityLabel,
  disabled = false,
  role = SEGMENT_ROLE.tab,
}: SegmentedControlProps<Value>) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const isRadio = role === SEGMENT_ROLE.radio;
  const isLargeText = useLargeText();
  const [hasBrokenLabel, setHasBrokenLabel] = useState(false);
  const isStacked = isLargeText || hasBrokenLabel;

  return (
    <View
      accessibilityLabel={accessibilityLabel}
      accessibilityRole={SEGMENT_GROUP_ROLE[role]}
      style={{ flexDirection: isStacked ? "column" : "row", gap: spacing.xs, padding: spacing.xs, borderRadius: radius.md, backgroundColor: colors.muted }}
    >
      {segments.map((segment) => {
        const isSelected = segment.value === value;
        return (
          <Pressable
            accessibilityLabel={segment.accessibilityLabel}
            accessibilityRole={role}
            // A radio is announced as checked and a tab as selected; giving a radio both would read it out twice.
            accessibilityState={isRadio ? { checked: isSelected, disabled } : { selected: isSelected, disabled }}
            disabled={disabled}
            key={segment.value}
            onPress={() => onChange(segment.value)}
            style={{
              flex: isStacked ? undefined : 1,
              minHeight: MIN_TOUCH_TARGET,
              alignItems: "center",
              justifyContent: "center",
              borderRadius: radius.md,
              borderWidth: 1,
              borderColor: isSelected ? colors.inputBorder : "transparent",
              backgroundColor: isSelected ? colors.card : "transparent",
              opacity: disabled ? DISABLED_OPACITY : 1,
            }}
          >
            <Text
              onTextLayout={(event) => {
                if (breaksMidWord(event)) setHasBrokenLabel(true);
              }}
              style={{
                fontSize: fontSize.sm,
                fontWeight: isSelected ? "600" : "400",
                color: isSelected ? colors.foreground : colors.mutedForeground,
              }}
            >
              {segment.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
