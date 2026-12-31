import { TRANSCRIPT_MAX_LENGTH } from "@myfoodlog/api-client/constants/extractionLimits";
import { VOICE_MEMO_MAX_SECONDS } from "@myfoodlog/api-client/constants/voice";
import { characterCount } from "@platform/core/utils/characterCount";
import { CharacterCounter, LoadingButton, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { VOICE_COPY } from "../../constants/voice";
import { TEST_IDS } from "../../constants/testIds";
import { useDishVoice } from "../../hooks/useDishVoice";
import { voiceFailureMessage } from "../../utils/voiceFailureOf";

interface VoiceMemoProps {
  /** The words of the memo, once it is done. The audio never gets this far. */
  onTranscript: (transcript: string) => void;
  /** The words are being turned into suggestions. */
  isFinding: boolean;
  disabled: boolean;
}

/**
 * Speak what you had. The phone turns it into text on the phone itself, the words show as they are heard, and Done (or
 * the minute running out) hands them on. Cancel drops them. Never shows or keeps more than the words.
 */
export default function VoiceMemo({ onTranscript, isFinding, disabled }: VoiceMemoProps) {
  const { colors, spacing, fontSize, radius } = useTheme();
  const voice = useDishVoice(onTranscript);
  const isListening = voice.phase === "listening";
  const isBusy = voice.phase === "asking" || voice.phase === "starting";
  if (!voice.isSupported && voice.failure === null) {
    return <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm }}>{VOICE_COPY.unsupported}</Text>;
  }
  return (
    <View style={{ gap: spacing.sm }}>
      {isListening || voice.phase === "finishing" ? (
        <View style={{ gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <Text accessibilityLiveRegion="polite" style={{ color: colors.foreground, fontSize: fontSize.sm, fontWeight: "600" }}>
              {isListening ? VOICE_COPY.listening : VOICE_COPY.finishing}
            </Text>
            <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm }}>{VOICE_COPY.elapsed(voice.seconds, VOICE_MEMO_MAX_SECONDS)}</Text>
          </View>
          <Text accessibilityLabel={VOICE_COPY.transcriptLabel} style={{ color: voice.heard === "" ? colors.mutedForeground : colors.foreground, fontSize: fontSize.md }} testID={TEST_IDS.voiceTranscript}>
            {voice.heard === "" ? VOICE_COPY.transcriptEmpty : voice.heard}
          </Text>
          <CharacterCounter counter={characterCount(voice.heard, TRANSCRIPT_MAX_LENGTH)} isOver={voice.heard.length > TRANSCRIPT_MAX_LENGTH} />
          <View style={{ flexDirection: "row", gap: spacing.sm }}>
            <View style={{ flex: 1 }}>
              <LoadingButton disabled={!isListening} isLoading={voice.phase === "finishing"} loadingText={VOICE_COPY.finishing} onPress={voice.stop} testID={TEST_IDS.voiceStop}>
                {VOICE_COPY.stop}
              </LoadingButton>
            </View>
            <View style={{ flex: 1 }}>
              <LoadingButton disabled={voice.phase === "finishing"} onPress={voice.cancel} testID={TEST_IDS.voiceCancel} variant="secondary">
                {VOICE_COPY.cancel}
              </LoadingButton>
            </View>
          </View>
        </View>
      ) : (
        <LoadingButton
          disabled={disabled}
          isLoading={isBusy || isFinding}
          loadingText={isFinding ? VOICE_COPY.finding : VOICE_COPY.getReady}
          onPress={() => void voice.start()}
          testID={TEST_IDS.voiceStart}
          variant="secondary"
        >
          {VOICE_COPY.start}
        </LoadingButton>
      )}
      {voice.failure === null ? null : (
        <Text accessibilityLiveRegion="polite" style={{ color: colors.destructiveText, fontSize: fontSize.sm }}>
          {voiceFailureMessage(voice.failure)}
        </Text>
      )}
    </View>
  );
}
