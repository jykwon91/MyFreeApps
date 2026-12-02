import { MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { Pressable, Text } from "react-native";
import { MAP_BOARD_MESSAGES } from "../../constants/gameBoard";

interface FiltersButtonProps {
  count: number;
  onPress: () => void;
}

/** The header's button for the filters sheet, with how many of its filters are on. */
export default function FiltersButton({ count, onPress }: FiltersButtonProps) {
  const { colors, spacing, fontSize } = useTheme();
  const label = count > 0 ? `${MAP_BOARD_MESSAGES.filters} (${count})` : MAP_BOARD_MESSAGES.filters;
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      onPress={onPress}
      style={{ minHeight: MIN_TOUCH_TARGET, minWidth: MIN_TOUCH_TARGET, alignItems: "center", justifyContent: "center", paddingHorizontal: spacing.sm }}
    >
      <Text style={{ fontSize: fontSize.md, color: colors.foreground, fontWeight: "600" }}>{label}</Text>
    </Pressable>
  );
}
