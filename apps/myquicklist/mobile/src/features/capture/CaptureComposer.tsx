import { CharacterCounter, LoadingButton, useAnnouncement, useTheme } from "@platform/mobile";
import { CAPTURE_COPY } from "@myquicklist/api-client/constants/copy";
import { ENTRY_TEXT_MAX_LENGTH } from "@myquicklist/api-client/constants/entryLimits";
import { formatCount } from "@myquicklist/api-client/utils/formatCount";
import { useState, type RefObject } from "react";
import { Text, TextInput, View, useWindowDimensions } from "react-native";
import { COMPOSER_LINE_HEIGHT, COMPOSER_MAX_LINES, SAVE_BUTTON_MIN_WIDTH } from "../../constants/capture";
import { TEST_IDS } from "../../constants/testIds";
import { captureNotice } from "../../utils/captureNotice";
import type { TextInputRef } from "../../types/TextInputRef";
import { fitToLimit } from "../../utils/fitToLimit";

const MAX = formatCount(ENTRY_TEXT_MAX_LENGTH);

interface CaptureComposerProps {
  fieldRef: RefObject<TextInputRef | null>;
  /** Resolves whether it saved; the screen gives the feedback either way. */
  save: (text: string) => Promise<boolean>;
  isSaving: boolean;
}

/**
 * The note box, pinned above the keyboard. Return adds a line (unlike the
 * web, where Enter saves): only the button saves. Once saved the box clears
 * and keeps the keyboard; a failed save leaves the words. It grows to six
 * lines, then scrolls. Near the limit it says how many characters are left,
 * and a paste that didn't fit says it was cut.
 */
export default function CaptureComposer({ fieldRef, save, isSaving }: CaptureComposerProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const { fontScale } = useWindowDimensions();
  const [text, setText] = useState("");
  const [pasteCut, setPasteCut] = useState(false);
  const left = ENTRY_TEXT_MAX_LENGTH - text.length;
  const counter = CAPTURE_COPY.counter(formatCount(text.length), MAX);
  const notice = captureNotice(pasteCut, left, MAX);
  // Android reads the notice from its live region; iOS needs the cut paste said aloud.
  useAnnouncement(pasteCut ? CAPTURE_COPY.pasteTruncated(MAX) : undefined, "polite");
  const maxHeight = COMPOSER_MAX_LINES * COMPOSER_LINE_HEIGHT * fontScale + 2 * spacing.sm;

  function change(raw: string): void {
    const fitted = fitToLimit(raw, ENTRY_TEXT_MAX_LENGTH);
    setText(fitted.text);
    setPasteCut(fitted.wasCut);
  }

  async function submit(): Promise<void> {
    const sent = text;
    if (await save(sent)) {
      // Words typed while it saved stay; only what was sent clears.
      setText((current) => (current === sent ? "" : current));
      setPasteCut(false);
    }
    fieldRef.current?.focus();
  }

  return (
    <View style={{ gap: spacing.xs, padding: spacing.md, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.card }}>
      <TextInput
        accessibilityHint={counter}
        accessibilityLabel={CAPTURE_COPY.fieldLabel}
        multiline
        onChangeText={change}
        placeholder={CAPTURE_COPY.placeholder}
        placeholderTextColor={colors.mutedForeground}
        ref={fieldRef}
        style={{
          maxHeight,
          minHeight: COMPOSER_LINE_HEIGHT * fontScale + 2 * spacing.sm,
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.sm,
          borderWidth: 1,
          borderColor: colors.inputBorder,
          borderRadius: radius.md,
          backgroundColor: colors.input,
          color: colors.foreground,
          fontSize: fontSize.md,
          lineHeight: COMPOSER_LINE_HEIGHT,
          textAlignVertical: "top",
        }}
        testID={TEST_IDS.captureField}
        value={text}
      />
      {notice === null ? null : (
        <Text accessibilityLiveRegion="polite" style={{ fontSize: fontSize.sm, color: colors.foreground }} testID={TEST_IDS.captureNotice}>
          {notice}
        </Text>
      )}
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.md }}>
        <CharacterCounter counter={counter} />
        <LoadingButton
          disabled={text.trim() === ""}
          isLoading={isSaving}
          loadingText={CAPTURE_COPY.saving}
          onPress={submit}
          style={{ minWidth: SAVE_BUTTON_MIN_WIDTH }}
          testID={TEST_IDS.captureSave}
        >
          {CAPTURE_COPY.save}
        </LoadingButton>
      </View>
    </View>
  );
}

