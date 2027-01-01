import { useTheme } from "@platform/mobile";
import { Pressable, Text } from "react-native";
import { COOK_LABEL_MAX_SCALE, COOK_TARGET_HEIGHT } from "../../constants/cook";

export default function CookBarButton({
  accessibilityHint,
  accessibilityLabel,
  disabled = false,
  isOutlined = false,
  isPrimary = false,
  label,
  onPress,
}: {
  accessibilityHint?: string;
  accessibilityLabel?: string;
  disabled?: boolean;
  isOutlined?: boolean;
  isPrimary?: boolean;
  label: string;
  onPress: () => void;
}) {
  const { colors, spacing, radius, fontSize } = useTheme();

  return (
    <Pressable
      accessibilityHint={accessibilityHint}
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: COOK_TARGET_HEIGHT,
        minWidth: COOK_TARGET_HEIGHT,
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: spacing.md,
        borderRadius: radius.md,
        backgroundColor: isPrimary ? colors.primary : "transparent",
        borderWidth: isOutlined ? 1 : 0,
        borderColor: colors.inputBorder,
        opacity: disabled && isPrimary ? 0.4 : pressed ? 0.7 : 1,
      })}
    >
      <Text
        maxFontSizeMultiplier={COOK_LABEL_MAX_SCALE}
        style={{
          // A disabled plain button is greyed by colour, not by fading: opacity left its label at 2.7:1 on white.
          color: isPrimary ? colors.primaryForeground : disabled ? colors.mutedForeground : colors.foreground,
          fontSize: fontSize.md,
          fontVariant: ["tabular-nums"],
          fontWeight: "600",
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}
