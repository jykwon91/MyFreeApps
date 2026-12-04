import { MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { Pressable, Text } from "react-native";

interface TextLinkProps {
  label: string;
  onPress: () => void;
}

/** A line of text that opens another screen, a full touch target tall. */
export default function TextLink({ label, onPress }: TextLinkProps) {
  const { colors, fontSize } = useTheme();
  return (
    <Pressable
      accessibilityRole="link"
      onPress={onPress}
      style={({ pressed }) => ({ minHeight: MIN_TOUCH_TARGET, justifyContent: "center", opacity: pressed ? 0.6 : 1 })}
    >
      <Text style={{ fontSize: fontSize.md, color: colors.primary }}>{label}</Text>
    </Pressable>
  );
}
