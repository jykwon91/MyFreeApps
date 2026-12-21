import {
  SUGGEST_COPY,
  SUBMIT_PROBLEM,
  SUBMIT_PROBLEM_HEADING,
  SUBMIT_PROBLEM_MESSAGE,
  SUBMIT_PROBLEM_VARIANT,
  SUBMIT_TICK_MS,
} from "@mygamingassistant/api-client/wow/data/featureRequests/suggestCopy";
import { SUGGEST_UI } from "@mygamingassistant/api-client/wow/data/featureRequests/suggestUiCopy";
import { useNow } from "@mygamingassistant/api-client/wow/hooks/useNow";
import { comeBackLabel } from "@mygamingassistant/api-client/wow/lib/featureRequests/featureRequestFormat";
import { secondsUntilUnblocked } from "@mygamingassistant/api-client/wow/lib/featureRequests/suggestForm";
import type { SubmitFailure } from "@mygamingassistant/api-client/wow/types/featureRequests/submitFailure";
import { Banner } from "@platform/mobile";
import type { ComponentProps } from "react";
import { View } from "react-native";
import { SUGGEST_TEST_IDS } from "../../../constants/wowSuggest";

interface SuggestionProblemProps {
  failure: SubmitFailure;
  /** When the rate limit lifts (ms epoch); null when unknown. */
  blockedUntil: number | null;
  /** Send the same text again (network and server problems): a fresh human check goes with it. */
  onRetry: () => void;
  retryDisabled: boolean;
  /** Back into the idea box, after a rejection. */
  onEdit: () => void;
}

/** Why the last send didn't come back with a story: the problem's heading and words, and what to do next. The draft is kept. */
export default function SuggestionProblem({ failure, blockedUntil, onRetry, retryDisabled, onEdit }: SuggestionProblemProps) {
  const now = useNow(SUBMIT_TICK_MS);
  const isRateLimited = failure.kind === SUBMIT_PROBLEM.rateLimited;
  const canRetry = failure.kind === SUBMIT_PROBLEM.network || failure.kind === SUBMIT_PROBLEM.server;
  const actions: NonNullable<ComponentProps<typeof Banner>["actions"]> = [];
  if (failure.kind === SUBMIT_PROBLEM.rejected) actions.push({ label: SUGGEST_UI.editAndTryAgain, onPress: onEdit });
  if (canRetry) actions.push({ label: SUGGEST_UI.retry, onPress: onRetry, disabled: retryDisabled, accessibilityHint: retryDisabled ? SUGGEST_COPY.waitingForCheck : undefined });
  const reason = SUBMIT_PROBLEM_MESSAGE[failure.kind];
  const message = `${SUBMIT_PROBLEM_HEADING[failure.kind]}. ${isRateLimited ? `${reason} ${comeBackLabel(secondsUntilUnblocked(blockedUntil, now))}` : reason}`;
  return (
    <View testID={SUGGEST_TEST_IDS.problem}>
      <Banner actions={actions} message={message} tone={SUBMIT_PROBLEM_VARIANT[failure.kind]} />
    </View>
  );
}
