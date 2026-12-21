import { useTheme } from "@platform/mobile";
import { Text } from "react-native";

interface PlainNoteProps {
  text: string;
  testID: string;
}

/** A note over a screen's content. Plain text: a note that is there when the screen opens is never announced. */
export default function PlainNote({ text, testID }: PlainNoteProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <Text style={{ padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.inputBorder, fontSize: fontSize.md, color: colors.foreground }} testID={testID}>
      {text}
    </Text>
  );
}
