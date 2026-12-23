import { Pressable, Text } from "react-native";
import { DISABLED_OPACITY } from "../constants/disabledOpacity";
import { SEGMENT_ROLE } from "../constants/segmentRole";
import { MIN_TOUCH_TARGET } from "../theme/touchTarget";
import { useTheme } from "../theme/useTheme";
import type { SegmentButtonProps } from "../types/SegmentButtonProps";

/** One segment of a SegmentedControl: a tab or radio with the selected one outlined. A `label` fit never wraps its text. */
export default function SegmentButton({ label, accessibilityLabel, isSelected, role, disabled, fit, onPress, onLayout, onTextLayout }: SegmentButtonProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const isRadio = role === SEGMENT_ROLE.radio;
  return (
    <Pressable
      accessibilityLabel={accessibilityLabel}
      accessibilityRole={role}
      // A radio is announced as checked and a tab as selected; giving a radio both would read it out twice.
      accessibilityState={isRadio ? { checked: isSelected, disabled } : { selected: isSelected, disabled }}
      disabled={disabled}
      onLayout={onLayout}
      onPress={onPress}
      style={{
        flex: fit === "share" ? 1 : undefined,
        flexGrow: fit === "label" ? 1 : undefined,
        minHeight: MIN_TOUCH_TARGET,
        paddingHorizontal: fit === "label" ? spacing.md : undefined,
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
        numberOfLines={fit === "label" ? 1 : undefined}
        onTextLayout={onTextLayout}
        style={{
          fontSize: fontSize.sm,
          // A sideways row keeps one weight: a bolder selected label would widen it and push the tabs after it along.
          fontWeight: isSelected || fit === "label" ? "600" : "400",
          color: isSelected ? colors.foreground : colors.mutedForeground,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}
