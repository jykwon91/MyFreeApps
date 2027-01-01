import { MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import Pin from "lucide-react-native/icons/pin";
import { Pressable } from "react-native";
import { PIN_ICON_SIZE } from "../../constants/mapBoardLayout";
import { PIN_MESSAGES } from "../../constants/boardPins";

interface PinToggleProps {
  isPinned: boolean;
  /** The lineup's name, so each button in a list says which lineup it pins. */
  lineupName: string;
  onToggle: () => void;
}

/** Pins a lineup for round mode, or takes it back: a filled pin when it is pinned. */
export default function PinToggle({ isPinned, lineupName, onToggle }: PinToggleProps) {
  const { colors } = useTheme();
  const tint = isPinned ? colors.primary : colors.mutedForeground;
  return (
    <Pressable
      accessibilityLabel={`${isPinned ? PIN_MESSAGES.unpin : PIN_MESSAGES.pin}: ${lineupName}`}
      accessibilityRole="button"
      accessibilityState={{ selected: isPinned }}
      onPress={onToggle}
      style={({ pressed }) => ({ width: MIN_TOUCH_TARGET, minHeight: MIN_TOUCH_TARGET, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.6 : 1 })}
    >
      <Pin color={tint} fill={isPinned ? tint : "none"} size={PIN_ICON_SIZE} />
    </Pressable>
  );
}
