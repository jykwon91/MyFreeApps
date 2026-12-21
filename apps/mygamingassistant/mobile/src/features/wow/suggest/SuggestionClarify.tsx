import {
  CLARIFY_ANSWER_MAX_LENGTH,
  SUBMIT_TICK_MS,
  SUGGEST_COPY,
} from "@mygamingassistant/api-client/wow/data/featureRequests/suggestCopy";
import { SUGGEST_UI } from "@mygamingassistant/api-client/wow/data/featureRequests/suggestUiCopy";
import { useNow } from "@mygamingassistant/api-client/wow/hooks/useNow";
import { isRateLimited, isWaitingForHumanCheck, suggestionCounterLabel } from "@mygamingassistant/api-client/wow/lib/featureRequests/suggestForm";
import type { AboutYouState } from "@mygamingassistant/api-client/wow/types/featureRequests/aboutYouState";
import type { SubmitFailure } from "@mygamingassistant/api-client/wow/types/featureRequests/submitFailure";
import type { SuggestionSubmitState } from "@mygamingassistant/api-client/wow/types/featureRequests/suggestionSubmitState";
import { FormField, useTheme } from "@platform/mobile";
import { useState, type ComponentRef, type Ref } from "react";
import { Text, TextInput, View } from "react-native";
import { QUESTION_RULE_WIDTH, SUGGEST_TEST_IDS } from "../../../constants/wowSuggest";
import TextLink from "../shared/TextLink";
import ResultHeading from "./ResultHeading";
import SuggestionProblem from "./SuggestionProblem";
import SuggestionProgress from "./SuggestionProgress";
import SuggestionSendButton from "./SuggestionSendButton";
import SuggestTurnstile from "./SuggestTurnstile";

interface SuggestionClarifyProps {
  submit: SuggestionSubmitState;
  aboutYou: AboutYouState;
  question: string;
  failure: SubmitFailure | null;
  /** The screen's "Write your idea" focuses the answer box while a question is open. */
  answerRef: Ref<ComponentRef<typeof TextInput>>;
}

/** "One quick question": the idea as sent, the question, a short answer — or "Skip, submit as is". */
export default function SuggestionClarify({ submit, aboutYou, question, failure, answerRef }: SuggestionClarifyProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const now = useNow(SUBMIT_TICK_MS);
  const [reply, setReply] = useState("");
  const { turnstile } = submit;
  const submitting = submit.submittingSince !== null;
  const rateLimited = isRateLimited(submit.blockedUntil, now);
  const waitingForCheck = isWaitingForHumanCheck(turnstile, submitting);
  const send = () => submit.answer(reply.trim(), aboutYou.context);

  return (
    <View style={{ gap: spacing.md }}>
      <ResultHeading>{SUGGEST_COPY.clarifyHeading}</ResultHeading>
      <View style={{ padding: spacing.md, borderLeftWidth: QUESTION_RULE_WIDTH, borderColor: colors.border, borderRadius: radius.md, backgroundColor: colors.muted }}>
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{submit.text}</Text>
      </View>
      <FormField
        counter={suggestionCounterLabel(reply.length, CLARIFY_ANSWER_MAX_LENGTH)}
        editable={!submitting}
        label={question}
        maxLength={CLARIFY_ANSWER_MAX_LENGTH}
        multiline
        onChangeText={setReply}
        ref={answerRef}
        testID={SUGGEST_TEST_IDS.clarifyAnswer}
        value={reply}
      />
      {failure !== null ? (
        <SuggestionProblem blockedUntil={submit.blockedUntil} failure={failure} onEdit={submit.correct} onRetry={send} retryDisabled={submitting || waitingForCheck} />
      ) : null}
      <SuggestTurnstile turnstile={turnstile} />
      <View style={{ gap: spacing.sm }}>
        <SuggestionSendButton blocked={rateLimited || reply.trim() === ""} label={SUGGEST_UI.send} onPress={send} submitting={submitting} waitingForCheck={waitingForCheck} />
        <TextLink isAction isDisabled={submitting || waitingForCheck || rateLimited} isSmall label={SUGGEST_UI.skipClarify} onPress={() => submit.answer("", aboutYou.context)} />
        {submit.submittingSince !== null ? <SuggestionProgress onCancel={submit.cancel} since={submit.submittingSince} /> : null}
      </View>
    </View>
  );
}
