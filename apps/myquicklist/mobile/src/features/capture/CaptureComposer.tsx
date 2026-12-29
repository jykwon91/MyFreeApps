import { CharacterCounter, LoadingButton, useAnnouncement, useTheme } from "@platform/mobile";
import { CAPTURE_COPY } from "@myquicklist/api-client/constants/copy";
import { ENTRY_TEXT_MAX_LENGTH } from "@myquicklist/api-client/constants/entryLimits";
import { formatCount } from "@myquicklist/api-client/utils/formatCount";
import { useState, type RefObject } from "react";
import { Text, TextInput, View, useWindowDimensions } from "react-native";
import { COMPOSER_LINE_HEIGHT, COMPOSER_MAX_LINES, SAVE_BUTTON_MIN_WIDTH } from "../../constants/capture";
import { TEST_IDS } from "../../constants/testIds";
import type { TextInputRef } from "../../types/TextInputRef";
import { captureNotice } from "../../utils/captureNotice";
import { fitToLimit } from "../../utils/fitToLimit";

const MAX = formatCount(ENTRY_TEXT_MAX_LENGTH);

interface CaptureComposerProps {
  fieldRef: RefObject<TextInputRef | null>;
  text: string;
  onChangeText: (text: string) => void;
  /** Saves what's in the box; the screen clears it at once and keeps the keyboard. */
  onSave: () => void;
  /** Why the last Save was refused (the phone's outbox is full), or null. */
  refusal: string | null;
  /** A save is going: the words stay, dimmed, and take no typing (the keyboard stays up). */
  isLocked: boolean;
  /** Sent straight away because the phone couldn't store it: Save says "Saving…". */
  isSaving: boolean;
}

/**
 * The note box, pinned above the keyboard. Return adds a line (unlike the
 * web, where Enter saves): only the button saves. It grows to six lines,
 * then scrolls. Near the limit it says how many characters are left, and a
 * paste that didn't fit says it was cut; a Save refused (the phone is holding
 * as many unsynced notes as it can) says why, under the words it left there.
 */
export default function CaptureComposer({ fieldRef, text, onChangeText, onSave, refusal, isLocked, isSaving }: CaptureComposerProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const { fontScale } = useWindowDimensions();
  const [pasteCut, setPasteCut] = useState(false);
  const left = ENTRY_TEXT_MAX_LENGTH - text.length;
  const isOver = left < 0;
  const counter = CAPTURE_COPY.counter(formatCount(text.length), MAX);
  const notice = captureNotice(pasteCut, Math.max(left, 0), MAX);
  // Android reads the notice from its live region; iOS needs the cut paste said aloud.
  useAnnouncement(pasteCut ? CAPTURE_COPY.pasteTruncated(MAX) : undefined, "polite");
  useAnnouncement(refusal ?? undefined, "polite");
  const maxHeight = COMPOSER_MAX_LINES * COMPOSER_LINE_HEIGHT * fontScale + 2 * spacing.sm;

  function change(raw: string): void {
    const fitted = fitToLimit(raw, ENTRY_TEXT_MAX_LENGTH);
    setPasteCut(fitted.wasCut);
    onChangeText(fitted.text);
  }

  function save(): void {
    setPasteCut(false);
    onSave();
  }

  return (
    <View
      style={{ gap: spacing.xs, padding: spacing.md, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.card }}
    >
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
          color: isLocked ? colors.mutedForeground : colors.foreground,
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
      {refusal === null ? null : (
        <Text accessibilityLiveRegion="polite" style={{ fontSize: fontSize.sm, color: colors.destructiveText }} testID={TEST_IDS.captureRefusal}>
          {refusal}
        </Text>
      )}
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.md }}>
        <CharacterCounter counter={counter} isOver={isOver} />
        <LoadingButton
          disabled={text.trim() === "" || isOver || isLocked}
          isLoading={isSaving}
          loadingText={CAPTURE_COPY.saving}
          onPress={save}
          style={{ minWidth: SAVE_BUTTON_MIN_WIDTH }}
          testID={TEST_IDS.captureSave}
        >
          {CAPTURE_COPY.save}
        </LoadingButton>
      </View>
    </View>
  );
}
