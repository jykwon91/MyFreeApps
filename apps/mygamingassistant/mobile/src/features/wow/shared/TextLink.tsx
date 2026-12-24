import { MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { Pressable, Text } from "react-native";
import { PRESSED_OPACITY, UNAVAILABLE_OPACITY } from "../../../constants/wowFade";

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
  /** Dimmed and ignoring taps, for one that can't be used right now. */
  isDisabled?: boolean;
  /** For one that does something in place (cancel, clear, skip) rather than going elsewhere: a screen reader says "button". */
  isAction?: boolean;
  testID?: string;
}

/** A line of text that opens another screen, a full touch target tall. */
export default function TextLink({ label, onPress, accessibilityLabel, isSmall = false, isMuted = false, isExpanded, isDisabled = false, isAction = false, testID }: TextLinkProps) {
  const { colors, fontSize } = useTheme();
  return (
    <Pressable
      accessibilityLabel={accessibilityLabel}
      accessibilityRole={isExpanded === undefined && !isAction ? "link" : "button"}
      accessibilityState={isDisabled || isExpanded !== undefined ? { disabled: isDisabled || undefined, expanded: isExpanded } : undefined}
      disabled={isDisabled}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => ({ minHeight: MIN_TOUCH_TARGET, justifyContent: "center", opacity: isDisabled ? UNAVAILABLE_OPACITY : pressed ? PRESSED_OPACITY : 1 })}
    >
      <Text style={{ fontSize: isSmall ? fontSize.sm : fontSize.md, color: isMuted ? colors.mutedForeground : colors.primary }}>{label}</Text>
    </Pressable>
  );
}
