import { MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { Pressable, Text } from "react-native";

interface RoundModeButtonProps {
  label: string;
  /** What a screen reader says, when it should say more than the label. */
  accessibilityLabel?: string;
  onPress: () => void;
}

/** A full-width button into or out of round mode; always on screen, never a key. */
export default function RoundModeButton({ label, accessibilityLabel, onPress }: RoundModeButtonProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <Pressable
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: MIN_TOUCH_TARGET,
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: spacing.lg,
        borderWidth: 1,
        borderRadius: radius.md,
        borderColor: colors.inputBorder,
        backgroundColor: pressed ? colors.muted : colors.card,
      })}
    >
      <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{label}</Text>
    </Pressable>
  );
}
