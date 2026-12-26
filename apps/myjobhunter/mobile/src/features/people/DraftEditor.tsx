import { AI_REFUSAL_MESSAGES } from "@myjobhunter/api-client/constants/aiRefusalMessages";
import { OUTREACH_DRAFT_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/outreachDraftMessages";
import { outreachDraftLimit } from "@myjobhunter/api-client/utils/outreachDraftLimit";
import { textLength } from "@platform/core/utils/textLength";
import { FormField, LoadingButton, useTheme } from "@platform/mobile";
import { Text, useWindowDimensions, View } from "react-native";
import { COPY_BLOCK_HINTS, DRAFT_LINE_HEIGHT_RATIO, DRAFT_MAX_SCREEN_SHARE, FOLLOW_UP_VISIBLE_LINES, NOTE_VISIBLE_LINES, PHONE_DRAFT_MESSAGES } from "../../constants/outreachDraft";
import type { DraftControlsProps } from "../../types/DraftControlsProps";
import DraftWait from "./DraftWait";

/** One message: how to write it, the text with how much of its length is used, and the ways to get it out of the app. */
export default function DraftEditor({ controls }: DraftControlsProps) {
  const { colors, spacing, fontSize } = useTheme();
  const { fontScale, height: windowHeight } = useWindowDimensions();
  const { kind, text, setText, writing, isSaving, isBusy, canWrite, isTooLong, copyBlock, profileUrl, isWaitAnnounced, notice, write, copy } = controls;
  const isNote = kind === "connection_note";
  const copyHint = copyBlock === null ? undefined : COPY_BLOCK_HINTS[copyBlock];

  return (
    <View style={{ gap: spacing.md }}>
      {canWrite ? (
        <LoadingButton
          accessibilityHint={PHONE_DRAFT_MESSAGES.writeHint}
          disabled={isBusy && writing === null}
          isLoading={writing === kind}
          loadingText={MESSAGES.writing}
          onPress={write}
          variant="secondary"
        >
          {text === "" ? MESSAGES.write : MESSAGES.regenerate}
        </LoadingButton>
      ) : (
        <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm }}>{AI_REFUSAL_MESSAGES.ai_not_enabled}</Text>
      )}
      {writing === null ? (
        <FormField
          autoCapitalize="sentences"
          counter={MESSAGES.counter(textLength(text), outreachDraftLimit(kind))}
          editable={!isBusy}
          error={isTooLong ? MESSAGES.noteTooLong : undefined}
          hint={isNote ? undefined : MESSAGES.followUpAim(outreachDraftLimit(kind))}
          inputStyle={{ maxHeight: Math.min(fontSize.md * fontScale * DRAFT_LINE_HEIGHT_RATIO * (isNote ? NOTE_VISIBLE_LINES : FOLLOW_UP_VISIBLE_LINES), windowHeight * DRAFT_MAX_SCREEN_SHARE) }}
          isCounterOver={isTooLong}
          label={isNote ? MESSAGES.noteLabel : MESSAGES.followUpLabel}
          multiline
          onChangeText={setText}
          placeholder={isNote ? MESSAGES.notePlaceholder : MESSAGES.followUpPlaceholder}
          value={text}
        />
      ) : (
        <DraftWait isAnnounced={isWaitAnnounced} />
      )}
      {isSaving ? <Text style={{ color: colors.mutedForeground, fontSize: fontSize.xs }}>{MESSAGES.saving}</Text> : null}
      {notice ? <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm }}>{notice.text}</Text> : null}
      <LoadingButton accessibilityHint={copyHint ?? PHONE_DRAFT_MESSAGES.copyHint} disabled={isBusy || copyBlock !== null} loadingText={MESSAGES.saving} onPress={() => copy(false)}>
        {MESSAGES.copy}
      </LoadingButton>
      {profileUrl ? (
        <LoadingButton accessibilityHint={copyHint ?? PHONE_DRAFT_MESSAGES.copyAndOpenHint} disabled={isBusy || copyBlock !== null} loadingText={MESSAGES.saving} onPress={() => copy(true)} variant="secondary">
          {MESSAGES.copyAndOpen}
        </LoadingButton>
      ) : null}
    </View>
  );
}
