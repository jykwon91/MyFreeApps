import { MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { Pressable, Text, View } from "react-native";
import type { OnboardingOptionTileProps } from "../../types/OnboardingOptionTileProps";

/** One answer as a card, its description under its name, ticked when picked, like the website's tiles. */
export default function OnboardingOptionTile({ option, isSelected, kind, onPress, disabled, testID }: OnboardingOptionTileProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <Pressable
      accessibilityHint={option.description}
      accessibilityLabel={option.label}
      accessibilityRole={kind}
      accessibilityState={{ checked: isSelected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: MIN_TOUCH_TARGET,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.md,
        padding: spacing.lg,
        borderRadius: radius.md,
        borderWidth: isSelected ? 2 : 1,
        borderColor: isSelected ? colors.primary : colors.inputBorder,
        backgroundColor: pressed ? colors.muted : colors.background,
        opacity: disabled ? 0.5 : 1,
      })}
      testID={testID}
    >
      <View style={{ flex: 1, gap: spacing.xs }}>
        <Text style={{ color: colors.foreground, fontSize: fontSize.md, fontWeight: "600" }}>{option.label}</Text>
        <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm }}>{option.description}</Text>
      </View>
      {isSelected ? <Text style={{ color: colors.primary, fontSize: fontSize.lg }}>✓</Text> : null}
    </Pressable>
  );
}
