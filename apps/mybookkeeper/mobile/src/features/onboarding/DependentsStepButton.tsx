import { MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { Pressable, Text } from "react-native";
import type { DependentsStepButtonProps } from "../../types/DependentsStepButtonProps";

/** A round − or + beside the dependents count, which it reads out as its value, so a tap is heard. */
export default function DependentsStepButton({ symbol, label, valueText, onPress, disabled, testID }: DependentsStepButtonProps) {
  const { colors, radius, fontSize } = useTheme();
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      accessibilityValue={{ text: valueText }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        width: MIN_TOUCH_TARGET,
        height: MIN_TOUCH_TARGET,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: radius.full,
        borderWidth: 1,
        borderColor: colors.inputBorder,
        backgroundColor: pressed ? colors.muted : colors.background,
        opacity: disabled ? 0.4 : 1,
      })}
      testID={testID}
    >
      <Text style={{ color: colors.foreground, fontSize: fontSize.xl, fontWeight: "500" }}>{symbol}</Text>
    </Pressable>
  );
}
