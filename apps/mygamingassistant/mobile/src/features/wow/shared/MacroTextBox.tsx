import { useTheme } from "@platform/mobile";
import { Platform, Text, View } from "react-native";
import { MONOSPACE_FONT } from "../../../constants/fonts";
import { MACRO_TEXT_TEST_ID } from "../../../constants/macroActions";

/** What gets typed into the game, as it will be pasted: monospace, and selectable by a long press. */
export default function MacroTextBox({ text }: { text: string }) {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <View style={{ padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.muted }}>
      <Text selectable style={{ fontFamily: Platform.select(MONOSPACE_FONT), fontSize: fontSize.sm, color: colors.foreground }} testID={MACRO_TEXT_TEST_ID}>
        {text}
      </Text>
    </View>
  );
}
