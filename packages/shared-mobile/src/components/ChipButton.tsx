import { Pressable, Text, View } from "react-native";
import { SEGMENT_ROLE } from "../constants/segmentRole";
import { MIN_TOUCH_TARGET } from "../theme/touchTarget";
import { useLargeText } from "../hooks/useLargeText";
import { useTheme } from "../theme/useTheme";
import type { ChipButtonProps } from "../types/ChipButtonProps";

/** A chip that does something when tapped: removes itself, adds a suggestion, or switches on and off. At least a full touch target tall; at large text sizes its label wraps by word and the chip grows to fit. */
export default function ChipButton({ label, accessibilityLabel, onPress, isChecked, isSingleChoice = false, disabled = false, icon }: ChipButtonProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const isSwitch = isChecked !== undefined;
  // At large text sizes a picture beside the label leaves it too little width for a long word (it would break mid-word), so the
  // picture goes above and the label gets the chip's whole width; the chip grows taller.
  const hasIcon = Boolean(icon);
  const isStacked = useLargeText() && hasIcon;
  return (
    <Pressable
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityRole={isSwitch ? (isSingleChoice ? SEGMENT_ROLE.radio : "checkbox") : "button"}
      accessibilityState={isSwitch ? { checked: isChecked, disabled } : { disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: MIN_TOUCH_TARGET,
        alignItems: "center",
        justifyContent: "center",
        flexDirection: isStacked ? "column" : "row",
        gap: spacing.xs,
        paddingHorizontal: spacing.md,
        paddingVertical: isStacked ? spacing.xs : 0,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: isChecked ? colors.primary : colors.inputBorder,
        backgroundColor: isChecked ? colors.primary : colors.card,
        opacity: disabled ? 0.5 : pressed ? 0.6 : 1,
      })}
    >
      {hasIcon ? (
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {icon}
        </View>
      ) : null}
      <Text style={{ flexShrink: 1, textAlign: isStacked ? "center" : undefined, fontSize: fontSize.sm, color: isChecked ? colors.primaryForeground : colors.foreground }}>{label}</Text>
    </Pressable>
  );
}
