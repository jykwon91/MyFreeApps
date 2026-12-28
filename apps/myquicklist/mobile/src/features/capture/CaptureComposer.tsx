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
  /** The box's height, for the toast to sit above it. */
  onHeight: (height: number) => void;
}

/**
 * The note box, pinned above the keyboard. Return adds a line (unlike the
 * web, where Enter saves): only the button saves. It grows to six lines,
 * then scrolls. Near the limit it says how many characters are left, and a
 * paste that didn't fit says it was cut.
 */
export default function CaptureComposer({ fieldRef, text, onChangeText, onSave, onHeight }: CaptureComposerProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const { fontScale } = useWindowDimensions();
  const [pasteCut, setPasteCut] = useState(false);
  const left = ENTRY_TEXT_MAX_LENGTH - text.length;
  const isOver = left < 0;
  const counter = CAPTURE_COPY.counter(formatCount(text.length), MAX);
  const notice = captureNotice(pasteCut, Math.max(left, 0), MAX);
  // Android reads the notice from its live region; iOS needs the cut paste said aloud.
  useAnnouncement(pasteCut ? CAPTURE_COPY.pasteTruncated(MAX) : undefined, "polite");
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
      onLayout={(event) => onHeight(event.nativeEvent.layout.height)}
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
        <CharacterCounter counter={counter} isOver={isOver} />
        <LoadingButton disabled={text.trim() === "" || isOver} onPress={save} style={{ minWidth: SAVE_BUTTON_MIN_WIDTH }} testID={TEST_IDS.captureSave}>
          {CAPTURE_COPY.save}
        </LoadingButton>
      </View>
    </View>
  );
}
