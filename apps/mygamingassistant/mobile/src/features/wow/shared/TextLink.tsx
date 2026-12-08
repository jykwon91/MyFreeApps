import { MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { Pressable, Text } from "react-native";

interface TextLinkProps {
  label: string;
  onPress: () => void;
  /** What a screen reader says, where the visible word alone ("Change") wouldn't say what it changes. */
  accessibilityLabel?: string;
  /** The size of the text around it, where this sits in a sentence. */
  isSmall?: boolean;
  /** Quieter than a link usually is, for one to something that is out of reach right now. */
  isMuted?: boolean;
}

/** A line of text that opens another screen, a full touch target tall. */
export default function TextLink({ label, onPress, accessibilityLabel, isSmall = false, isMuted = false }: TextLinkProps) {
  const { colors, fontSize } = useTheme();
  return (
    <Pressable
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="link"
      onPress={onPress}
      style={({ pressed }) => ({ minHeight: MIN_TOUCH_TARGET, justifyContent: "center", opacity: pressed ? 0.6 : 1 })}
    >
      <Text style={{ fontSize: isSmall ? fontSize.sm : fontSize.md, color: isMuted ? colors.mutedForeground : colors.primary }}>{label}</Text>
    </Pressable>
  );
}
