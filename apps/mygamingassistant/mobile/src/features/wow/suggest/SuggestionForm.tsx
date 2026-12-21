import {
  SUBMIT_PROBLEM,
  SUBMIT_PROBLEM_MESSAGE,
  SUBMIT_TICK_MS,
  SUGGEST_COPY,
  SUGGESTION_MAX_LENGTH,
} from "@mygamingassistant/api-client/wow/data/featureRequests/suggestCopy";
import { useNow } from "@mygamingassistant/api-client/wow/hooks/useNow";
import { isRateLimited, isWaitingForHumanCheck, suggestionCounterLabel } from "@mygamingassistant/api-client/wow/lib/featureRequests/suggestForm";
import type { AboutYouState } from "@mygamingassistant/api-client/wow/types/featureRequests/aboutYouState";
import type { SubmitFailure } from "@mygamingassistant/api-client/wow/types/featureRequests/submitFailure";
import type { SuggestionSubmitState } from "@mygamingassistant/api-client/wow/types/featureRequests/suggestionSubmitState";
import { FormField, useTheme } from "@platform/mobile";
import type { ComponentRef, Ref } from "react";
import { Text, TextInput, View } from "react-native";
import { SUGGEST_TEST_IDS } from "../../../constants/wowSuggest";
import SuggestionAboutYou from "./SuggestionAboutYou";
import SuggestionProblem from "./SuggestionProblem";
import SuggestionProgress from "./SuggestionProgress";
import SuggestionSendButton from "./SuggestionSendButton";
import SuggestTurnstile from "./SuggestTurnstile";

interface SuggestionFormProps {
  submit: SuggestionSubmitState;
  aboutYou: AboutYouState;
  failure: SubmitFailure | null;
  /** Back from "That's not what I meant". */
  correcting: boolean;
  ideaRef: Ref<ComponentRef<typeof TextInput>>;
  onEditIdea: () => void;
}

/** The idea box with its count, "About you", the human check and "Send my idea", with whatever went wrong last time above the button. */
export default function SuggestionForm({ submit, aboutYou, failure, correcting, ideaRef, onEditIdea }: SuggestionFormProps) {
  const { colors, spacing, fontSize } = useTheme();
  const now = useNow(SUBMIT_TICK_MS);
  const { turnstile } = submit;
  const submitting = submit.submittingSince !== null;
  const rateLimited = isRateLimited(submit.blockedUntil, now);
  const waitingForCheck = isWaitingForHumanCheck(turnstile, submitting);
  const send = () => submit.send(aboutYou.context);
  const isTooShort = failure?.kind === SUBMIT_PROBLEM.tooShort;

  return (
    <View style={{ gap: spacing.md }}>
      {correcting ? <Text style={{ fontSize: fontSize.sm, color: colors.primary }}>{SUGGEST_COPY.wrongHint}</Text> : null}
      <FormField
        counter={suggestionCounterLabel(submit.text.length)}
        isCounterOver={submit.text.length > SUGGESTION_MAX_LENGTH}
        editable={!submitting}
        error={isTooShort ? SUBMIT_PROBLEM_MESSAGE.too_short : undefined}
        hint={SUGGEST_COPY.helper}
        label={SUGGEST_COPY.label}
        maxLength={SUGGESTION_MAX_LENGTH}
        multiline
        onChangeText={submit.setText}
        placeholder={SUGGEST_COPY.placeholder}
        ref={ideaRef}
        required
        testID={SUGGEST_TEST_IDS.idea}
        value={submit.text}
      />
      <SuggestionAboutYou aboutYou={aboutYou} disabled={submitting} />
      {failure !== null && !isTooShort ? (
        <SuggestionProblem blockedUntil={submit.blockedUntil} failure={failure} onEdit={onEditIdea} onRetry={send} retryDisabled={submitting || waitingForCheck} />
      ) : null}
      <SuggestTurnstile turnstile={turnstile} />
      <View style={{ gap: spacing.sm }}>
        <SuggestionSendButton blocked={rateLimited} label={SUGGEST_COPY.submit} onPress={send} submitting={submitting} waitingForCheck={waitingForCheck} />
        {submit.submittingSince !== null ? <SuggestionProgress onCancel={submit.cancel} since={submit.submittingSince} /> : null}
        <Text style={{ fontSize: fontSize.xs, color: colors.mutedForeground }}>{SUGGEST_COPY.privacy}</Text>
      </View>
    </View>
  );
}
