import type { LucideIcon } from "lucide-react-native";
import { MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { Pressable, Text } from "react-native";
import { MAP_BUTTON_ICON_SIZE } from "../../../constants/wowMap";
import { PRESSED_OPACITY } from "../../../constants/wowFade";

interface MapIconButtonProps {
  icon: LucideIcon;
  /** What a screen reader says; also shown when `isLabelShown`. */
  label: string;
  onPress: () => void;
  disabled?: boolean;
  isLabelShown?: boolean;
}

/** A touch-target button over or beside the map; disabled, it is muted with only its outline. */
export default function MapIconButton({ icon: Icon, label, onPress, disabled = false, isLabelShown = false }: MapIconButtonProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const tint = disabled ? colors.mutedForeground : colors.foreground;
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={spacing.xs}
      onPress={onPress}
      style={({ pressed }) => ({
        minWidth: MIN_TOUCH_TARGET,
        minHeight: MIN_TOUCH_TARGET,
        paddingHorizontal: isLabelShown ? spacing.sm : 0,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: spacing.xs,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: disabled ? colors.border : colors.inputBorder,
        backgroundColor: disabled ? colors.muted : colors.card,
        opacity: pressed ? PRESSED_OPACITY : 1,
      })}
    >
      <Icon color={tint} size={MAP_BUTTON_ICON_SIZE} />
      {isLabelShown ? <Text style={{ fontSize: fontSize.sm, color: tint }}>{label}</Text> : null}
    </Pressable>
  );
}
