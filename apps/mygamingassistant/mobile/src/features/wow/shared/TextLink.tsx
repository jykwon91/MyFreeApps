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
  /** For a link that opens something in place rather than going elsewhere: it reads as a button, open or shut. */
  isExpanded?: boolean;
}

/** A line of text that opens another screen, a full touch target tall. */
export default function TextLink({ label, onPress, accessibilityLabel, isSmall = false, isMuted = false, isExpanded }: TextLinkProps) {
  const { colors, fontSize } = useTheme();
  return (
    <Pressable
      accessibilityLabel={accessibilityLabel}
      accessibilityRole={isExpanded === undefined ? "link" : "button"}
      accessibilityState={isExpanded === undefined ? undefined : { expanded: isExpanded }}
      onPress={onPress}
      style={({ pressed }) => ({ minHeight: MIN_TOUCH_TARGET, justifyContent: "center", opacity: pressed ? 0.6 : 1 })}
    >
      <Text style={{ fontSize: isSmall ? fontSize.sm : fontSize.md, color: isMuted ? colors.mutedForeground : colors.primary }}>{label}</Text>
    </Pressable>
  );
}
