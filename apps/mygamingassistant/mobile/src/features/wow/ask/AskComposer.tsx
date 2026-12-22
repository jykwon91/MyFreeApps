import { ASK_COPY } from "@mygamingassistant/api-client/wow/data/ask/askCopy";
import { ASK_LIMITS } from "@mygamingassistant/api-client/wow/data/ask/askLimits";
import { FormField, LoadingButton, PinnedBar, useTheme } from "@platform/mobile";
import { Keyboard, PixelRatio } from "react-native";
import { ASK_LAYOUT, ASK_MESSAGES, ASK_TEST_IDS } from "../../../constants/wowAsk";

interface AskComposerProps {
  value: string;
  onChange: (text: string) => void;
  onSend: (text: string) => void;
  busy: boolean;
  /** No sending at all (chat full); typing still works. */
  disabled: boolean;
}

/** The question box, pinned above the keyboard, with its "used / max" count; Send shows its spinner the moment it is tapped. */
export default function AskComposer({ value, onChange, onSend, busy, disabled }: AskComposerProps) {
  const { colors, spacing, fontSize } = useTheme();
  const hasText = value.trim() !== "";
  const canSend = !busy && !disabled && hasText;
  // The box grows with what is typed, up to a few lines (more as the phone's text grows), then scrolls inside.
  const maxHeight = ASK_LAYOUT.composerMaxLines * fontSize.md * ASK_LAYOUT.composerLineHeightFactor * PixelRatio.getFontScale();
  let hint: string | undefined;
  if (busy) hint = ASK_MESSAGES.sendBusy;
  else if (!disabled && !hasText) hint = ASK_MESSAGES.sendNeedsText;
  return (
    <PinnedBar
      bottomSpacing={spacing.md}
      style={{ gap: spacing.sm, paddingHorizontal: spacing.lg, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.background }}
    >
      <FormField
        counter={ASK_COPY.counter(value.length)}
        inputStyle={{ maxHeight }}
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
