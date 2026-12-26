import { ASK_COPY } from "@mygamingassistant/api-client/wow/data/ask/askCopy";
import { ASK_LIMITS } from "@mygamingassistant/api-client/wow/data/ask/askLimits";
import { FormField, LoadingButton, PinnedBar, useTheme } from "@platform/mobile";
import { Keyboard, PixelRatio, useWindowDimensions } from "react-native";
import { ASK_LAYOUT, ASK_MESSAGES, ASK_TEST_IDS } from "../../../constants/wowAsk";

interface AskComposerProps {
  value: string;
  onChange: (text: string) => void;
  onSend: (text: string) => void;
  busy: boolean;
  /** Why nothing can be sent now (chat full, or the server asked for a wait); typing still works. Null when sending is open. */
  disabledReason: string | null;
}

/** The question box, pinned above the keyboard, with its "used / max" count; Send shows its spinner the moment it is tapped. */
export default function AskComposer({ value, onChange, onSend, busy, disabledReason }: AskComposerProps) {
  const { colors, spacing, fontSize } = useTheme();
  const hasText = value.trim() !== "";
  const canSend = !busy && disabledReason === null && hasText;
  const { height: windowHeight } = useWindowDimensions();
  // The empty box is two lines plus padding and grows with what is typed up to the cap, then scrolls inside. The cap is
  // four lines at the phone's text size (padding included, so about three lines of text at the default size), and never
  // more than a share of the screen, so the answer above it keeps room and Send stays on screen. FormField scales the
  // minimum with the text size and keeps it within the cap; at the largest sizes the two meet and the empty box is the cap.
  const minHeight = ASK_LAYOUT.composerMinLines * fontSize.md * ASK_LAYOUT.composerLineHeightFactor + spacing.md * 2;
  const maxHeight = Math.min(
    ASK_LAYOUT.composerMaxLines * fontSize.md * ASK_LAYOUT.composerLineHeightFactor * PixelRatio.getFontScale(),
    windowHeight * ASK_LAYOUT.composerMaxScreenShare,
  );
  let hint: string | undefined;
  if (busy) hint = ASK_MESSAGES.sendBusy;
  else if (disabledReason !== null) hint = disabledReason;
  else if (!hasText) hint = ASK_MESSAGES.sendNeedsText;
  return (
    <PinnedBar
      bottomSpacing={spacing.md}
      style={{ gap: spacing.sm, paddingHorizontal: spacing.lg, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.background }}
    >
      <FormField
        counter={ASK_COPY.counter(value.length)}
        inputStyle={{ minHeight, maxHeight }}
        label={ASK_COPY.composerLabel}
        maxLength={ASK_LIMITS.questionMaxChars}
        multiline
        onChangeText={onChange}
        placeholder={ASK_COPY.composerPlaceholder}
        testID={ASK_TEST_IDS.input}
        value={value}
      />
      <LoadingButton
        accessibilityHint={hint}
        disabled={!canSend}
        isLoading={busy}
        loadingText={ASK_COPY.sending}
        onPress={() => {
          Keyboard.dismiss();
          onSend(value);
        }}
        testID={ASK_TEST_IDS.send}
      >
        {ASK_COPY.send}
      </LoadingButton>
    </PinnedBar>
  );
}
