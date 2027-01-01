import { useState } from "react";
import { ScrollView, View, type TextLayoutEvent } from "react-native";
import { SEGMENT_GROUP_ROLE, SEGMENT_ROLE } from "../constants/segmentRole";
import { useLargeText } from "../hooks/useLargeText";
import { useScrollSegmentIntoView } from "../hooks/useScrollSegmentIntoView";
import { useTheme } from "../theme/useTheme";
import type { SegmentFit } from "../types/SegmentButtonProps";
import type { SegmentedControlProps } from "../types/SegmentedControlProps";
import SegmentButton from "./SegmentButton";

function fitOf(isScrollable: boolean, isStacked: boolean): SegmentFit {
  if (isScrollable) return "label";
  return isStacked ? "stack" : "share";
}

/** A line that ends without a space before the next one broke inside a word. */
function breaksMidWord(event: TextLayoutEvent): boolean {
  return event.nativeEvent.lines.slice(0, -1).some((line) => !/\s$/.test(line.text));
}

/**
 * Segments side by side, each as wide as the others. When a label can't fit its share without breaking inside a word
 * (a long tree name at 375 pt, or any label at a large text size), they stack one to a row instead, which gives each the full width.
 * With `isScrollable` they never stack: each is as wide as its label, on one line, in a row that slides sideways with the selected
 * one kept in view (for more segments than a phone's width holds, and any added later).
 */
export default function SegmentedControl<Value extends string>({
  segments,
  value,
  onChange,
  accessibilityLabel,
  disabled = false,
  role = SEGMENT_ROLE.tab,
  isScrollable = false,
}: SegmentedControlProps<Value>) {
  const { colors, spacing, radius } = useTheme();
  const isLargeText = useLargeText();
  const [hasBrokenLabel, setHasBrokenLabel] = useState(false);
  const isStacked = !isScrollable && (isLargeText || hasBrokenLabel);
  const { measure, scrollProps } = useScrollSegmentIntoView(value, spacing.xs);
  const fit = fitOf(isScrollable, isStacked);

  const buttons = segments.map((segment) => (
    <SegmentButton
      accessibilityLabel={segment.accessibilityLabel}
      disabled={disabled}
      fit={fit}
      isSelected={segment.value === value}
      key={segment.value}
      label={segment.label}
      onLayout={isScrollable ? measure(segment.value) : undefined}
      onPress={() => onChange(segment.value)}
      onTextLayout={isScrollable ? undefined : (event) => breaksMidWord(event) && setHasBrokenLabel(true)}
      role={role}
    />
  ));
  return (
    <View
      accessibilityLabel={accessibilityLabel}
      accessibilityRole={SEGMENT_GROUP_ROLE[role]}
      style={{ flexDirection: isStacked ? "column" : "row", gap: spacing.xs, padding: spacing.xs, borderRadius: radius.md, backgroundColor: colors.muted }}
    >
      {isScrollable ? (
        <ScrollView {...scrollProps} contentContainerStyle={{ flexGrow: 1, gap: spacing.xs }} horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false}>
          {buttons}
        </ScrollView>
      ) : (
        buttons
      )}
    </View>
  );
}
