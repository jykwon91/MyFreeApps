import { usePracticeSession } from "@mylanguagetutor/api-client/hooks/usePracticeSession";
import { PRACTICE_COPY } from "@mylanguagetutor/api-client/constants/practiceCopy";
import { useVoiceInput } from "@mylanguagetutor/api-client/hooks/useVoiceInput";
import { startConversationPrompt } from "@mylanguagetutor/api-client/utils/startConversationPrompt";
import { latestReply } from "@mylanguagetutor/api-client/utils/latestReply";
import { phaseAnnouncement } from "@mylanguagetutor/api-client/utils/phaseAnnouncement";
import { typedAnswerPlaceholder } from "@mylanguagetutor/api-client/utils/typedAnswerPlaceholder";
import { HeaderKeyboardAvoidingView, PinnedBar, useAnnouncement, useTheme } from "@platform/mobile";
import { TurnstileChallenge, useTurnstileChallenge } from "@platform/mobile/captcha";
import { type ComponentRef, useCallback, useRef, useState } from "react";
import { type NativeScrollEvent, type NativeSyntheticEvent, ScrollView, Text, type TextInput, View } from "react-native";
import { useAwakeUntilIdle } from "../../hooks/useAwakeUntilIdle";
import { TURNSTILE_SITE_KEY, WEB_BASE_URL } from "../../constants/api";
import { useOnBackground } from "../../hooks/useOnBackground";
import { useOnDeviceRecognition } from "../../hooks/useOnDeviceRecognition";
import { useCorrectionsAnnouncement } from "../../hooks/useCorrectionsAnnouncement";
import { useOnResume } from "../../hooks/useOnResume";
import { useSpeechInput } from "../../hooks/useSpeechInput";
import { useTutorVoice } from "../../hooks/useTutorVoice";
import { useStickToBottom } from "../../hooks/useStickToBottom";
import { useVoicePrivacy } from "../../hooks/useVoicePrivacy";
import { streamTurn } from "../../lib/streamTurn";
import type { ConversationProps } from "../../types/ConversationProps";
import { recognizerPrivacy } from "../../utils/recognizerPrivacy";
import Composer from "./Composer";
import ConversationHeader from "./ConversationHeader";
import KeepAwake from "./KeepAwake";
import PracticeNoticeBanner from "./PracticeNoticeBanner";
import ScenarioCompleteBanner from "./ScenarioCompleteBanner";
import SessionBlockNotice from "./SessionBlockNotice";
import Transcript from "./Transcript";
import TurnErrorBanner from "./TurnErrorBanner";

/**
 * A conversation in one scenario, as the website's practice page runs it: speak (or type) an answer,
 * read and hear the reply as it streams, see corrections, answer again. Speaking is tap to talk: the
 * phone stops listening once the learner goes quiet and sends what it heard; tapping the microphone
 * while the tutor speaks interrupts it. Screen readers are also told each finished
 * reply, and then its suggestions, the note that they didn't arrive and the retry prompt, as the website's live region tells them: TalkBack speaks on its own audio stream while the
 * tutor's voice plays as media, so a learner who has the media volume down still hears it. Going to the background stops a reply mid-stream as a
 * dropped connection would, and the learner tries again from there, as on the website; a reply that
 * has fully arrived is left to finish, and once the app is back it is waited on while its connection
 * still sends anything, so a dropped one doesn't leave Send on "Sending". The
 * screen stays awake while the learner can answer, until they've been idle a while. Speech stops on
 * a new turn, on leaving the screen and in the background, and listening stops there too, dropping what
 * was heard rather than sending half an answer.
 */
export default function Conversation({ language, scenario, level }: ConversationProps) {
  const { colors, spacing, fontSize } = useTheme();
  const synthesis = useTutorVoice(language.tts_locale);
  const captcha = useTurnstileChallenge(TURNSTILE_SITE_KEY, WEB_BASE_URL);
  const session = usePracticeSession({
    languageCode: language.code,
    ttsLocale: language.tts_locale,
    scenarioSlug: scenario.slug,
    level,
    sessionCaptcha: captcha,
    streamTurn,
    speak: synthesis.enqueue,
    stopSpeaking: synthesis.cancel,
    speakAll: synthesis.speakAll,
  });
  const [completeDismissed, setCompleteDismissed] = useState(false);
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const { scroller, onScroll, onContentSizeChange, onLayout, stick } = useStickToBottom();

  const send = (text: string) => {
    stick();
    session.send(text);
  };

  const onDevice = useOnDeviceRecognition(language.stt_locale);
  const recognition = useSpeechInput(language.stt_locale, onDevice, send);
  const privacy = recognizerPrivacy(onDevice);
  const privacyAck = useVoicePrivacy(privacy);
  const busy = session.busy;
  const block = session.block;
  // A turn that failed before it had a bubble (check refused, connection down, session gone) puts its words back in the field.
  const refusedText = session.failure && session.failure.entryKey === null ? session.failure.text : undefined;
  const showCheck = session.sessionId === null && !block;
  const focusTypedAnswer = useCallback(() => input.current?.focus(), []);
  const voice = useVoiceInput({
    recognition,
    speaking: synthesis.speaking,
    stopSpeaking: synthesis.cancel,
    requestPhase: session.requestPhase,
    block,
    canStart: session.canStart,
    privacyAcked: privacyAck.acked === true,
    ackPrivacy: privacyAck.ack,
    focusTypedAnswer,
  });
  useOnBackground(recognition.abort);
  useOnBackground(session.interrupt);
  useOnBackground(synthesis.cancel);
  useOnResume(session.resume, 0);
  useAnnouncement(latestReply(session.entries), "polite");
  useCorrectionsAnnouncement(session.entries);
  useAnnouncement(phaseAnnouncement(voice.phase, voice.view), "polite");
  const { awake, onActivity } = useAwakeUntilIdle(busy || recognition.listening);

  const scroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    onScroll(event);
    onActivity();
  };

  return (
    <HeaderKeyboardAvoidingView>
      <ScrollView
        contentContainerStyle={{ flexGrow: 1, gap: spacing.lg, padding: spacing.lg }}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={onContentSizeChange}
        onLayout={onLayout}
        onScroll={scroll}
        ref={scroller}
        scrollEventThrottle={16}
        testID="conversation"
      >
        <ConversationHeader goalsMet={session.scenarioState.goals_met} scenario={scenario} />
        {session.entries.length === 0 ? (
          <Text style={{ paddingVertical: spacing.xl, color: colors.mutedForeground, fontSize: fontSize.sm, textAlign: "center" }}>
            {startConversationPrompt(language.display_name)}
          </Text>
        ) : (
          <Transcript
            busy={busy}
            canReplay={voice.canReplay}
            entries={session.entries}
            languageName={language.display_name}
            onReplay={session.replay}
            onSkipRetry={session.dismissRetryPrompt}
            onTryRetry={voice.tryRetry}
            waiting={session.requestPhase === "waiting"}
          />
        )}
        {session.scenarioState.complete && !completeDismissed ? <ScenarioCompleteBanner onKeepTalking={() => setCompleteDismissed(true)} /> : null}
        {session.failure ? <TurnErrorBanner failure={session.failure} onDismiss={session.dismissFailure} onRetry={session.retry} /> : null}
        {session.notice ? <PracticeNoticeBanner notice={session.notice} onDismiss={session.dismissNotice} /> : null}
      </ScrollView>
      <PinnedBar bottomSpacing={spacing.lg} style={{ padding: spacing.lg, borderTopWidth: 1, borderColor: colors.border }}>
        {showCheck ? (
          <View style={{ gap: spacing.sm, paddingBottom: session.canStart ? 0 : spacing.sm }}>
            <TurnstileChallenge {...captcha.challengeProps} collapseWhenDone />
            {!session.canStart ? (
              <Text style={{ color: colors.mutedForeground, fontSize: fontSize.xs }}>{PRACTICE_COPY.checkFirst}</Text>
            ) : null}
          </View>
        ) : null}
        {block ? (
          <SessionBlockNotice block={block} />
        ) : (
          <Composer
            busy={busy}
            canSend={session.canStart}
            inputRef={input}
            onActivity={onActivity}
            onSend={send}
            placeholder={typedAnswerPlaceholder(language.display_name)}
            privacy={privacyAck.acked === null ? null : privacy}
            restore={refusedText}
            recognition={recognition}
            voice={voice}
          />
        )}
      </PinnedBar>
      {awake && !block ? <KeepAwake /> : null}
    </HeaderKeyboardAvoidingView>
  );
}
