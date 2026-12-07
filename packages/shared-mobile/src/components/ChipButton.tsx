import { Pressable, Text, View } from "react-native";
import { SEGMENT_ROLE } from "../constants/segmentRole";
import { MIN_TOUCH_TARGET } from "../theme/touchTarget";
import { useTheme } from "../theme/useTheme";
import type { ChipButtonProps } from "../types/ChipButtonProps";

/** A chip that does something when tapped: removes itself, adds a suggestion, or switches on and off. A full touch target tall. */
export default function ChipButton({ label, accessibilityLabel, onPress, isChecked, isSingleChoice = false, disabled = false, icon }: ChipButtonProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const isSwitch = isChecked !== undefined;
  return (
    <Pressable
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityRole={isSwitch ? (isSingleChoice ? SEGMENT_ROLE.radio : "checkbox") : "button"}
      accessibilityState={isSwitch ? { checked: isChecked, disabled } : { disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: MIN_TOUCH_TARGET,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: spacing.xs,
        paddingHorizontal: spacing.md,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: isChecked ? colors.primary : colors.inputBorder,
        backgroundColor: isChecked ? colors.primary : colors.card,
        opacity: disabled ? 0.5 : pressed ? 0.6 : 1,
      })}
    >
      {icon ? (
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {icon}
        </View>
      ) : null}
      <Text style={{ flexShrink: 1, fontSize: fontSize.sm, color: isChecked ? colors.primaryForeground : colors.foreground }}>{label}</Text>
    </Pressable>
  );
}
