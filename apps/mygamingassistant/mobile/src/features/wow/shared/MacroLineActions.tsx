import { MACROS_COPY } from "@mygamingassistant/api-client/wow/data/macros/macrosCopy";
import { LoadingButton, useCopyText, useTheme, useToast } from "@platform/mobile";
import { Keyboard, Share, View } from "react-native";
import { MACRO_ACTION_MESSAGES } from "../../../constants/macroActions";

interface MacroLineActionsProps {
  /** What's pasted into the game. */
  text: string;
  /** The macro's title, for the buttons' names and the messages. */
  title: string;
}

/** Copy a macro, or share it: the game is on a computer, so sharing is how the text gets there. */
export default function MacroLineActions({ text, title }: MacroLineActionsProps) {
  const { spacing } = useTheme();
  const { showToast } = useToast();
  const copyText = useCopyText();

  async function share(): Promise<void> {
    // The share sheet covers the screen; a field's keyboard would otherwise be up behind it, and after it.
    Keyboard.dismiss();
    try {
      await Share.share({ message: text });
    } catch {
      showToast(MACRO_ACTION_MESSAGES.shareFailed(title), "error");
    }
  }

  return (
    <View style={{ flexDirection: "row", gap: spacing.sm }}>
      <LoadingButton
        accessibilityLabel={MACROS_COPY.copyName(title)}
        loadingText={MACRO_ACTION_MESSAGES.copying}
        onPress={() => copyText(text, MACROS_COPY.copied(title), MACRO_ACTION_MESSAGES.copyFailed(title))}
        style={{ flex: 1 }}
        variant="secondary"
      >
        {MACRO_ACTION_MESSAGES.copy}
      </LoadingButton>
      <LoadingButton
        accessibilityLabel={MACRO_ACTION_MESSAGES.shareName(title)}
        loadingText={MACRO_ACTION_MESSAGES.sharing}
        onPress={share}
        style={{ flex: 1 }}
        variant="secondary"
      >
        {MACRO_ACTION_MESSAGES.share}
      </LoadingButton>
    </View>
  );
}
