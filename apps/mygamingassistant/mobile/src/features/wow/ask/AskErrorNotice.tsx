import { ASK_COPY } from "@mygamingassistant/api-client/wow/data/ask/askCopy";
import { ASK_FAILURE_ACTION, ASK_FAILURE_ACTIONS } from "@mygamingassistant/api-client/wow/data/ask/askFailureActions";
import { ASK_FAILURE } from "@mygamingassistant/api-client/wow/data/ask/askFailureKinds";
import { useCountdown } from "@mygamingassistant/api-client/wow/hooks/ask/useCountdown";
import type { AskFailure } from "@mygamingassistant/api-client/wow/types/ask/askFailure";
import { Banner, useAnnouncement } from "@platform/mobile";
import type { ComponentProps } from "react";
import { View } from "react-native";
import { ASK_MESSAGES, ASK_TEST_IDS } from "../../../constants/wowAsk";

interface AskErrorNoticeProps {
  failure: AskFailure;
  onRetry: () => void;
  onNewChat: () => void;
}

/**
 * Why the last question didn't get an answer, and what to do: Try again (held back while the server's Retry-After counts
 * down), New chat when the chat has expired, or nothing for the daily cap. Remount it per failure.
 */
export default function AskErrorNotice({ failure, onRetry, onNewChat }: AskErrorNoticeProps) {
  const isDailyLimit = failure.kind === ASK_FAILURE.dailyLimit;
  const waiting = isDailyLimit ? null : failure.retryAfterSeconds;
  const left = useCountdown(waiting);
  // The count is for the eye; what is read out is that the wait is over.
  useAnnouncement(waiting !== null && left === 0 ? ASK_MESSAGES.retryReady : undefined, "polite", { onChangeOnly: true });
  const action = ASK_FAILURE_ACTIONS[failure.kind];
  const actions: NonNullable<ComponentProps<typeof Banner>["actions"]> = [];
  if (action === ASK_FAILURE_ACTION.retry) actions.push({ label: left > 0 ? ASK_COPY.retryIn(left) : ASK_COPY.retry, onPress: onRetry, disabled: left > 0 });
  if (action === ASK_FAILURE_ACTION.newChat) actions.push({ label: ASK_COPY.newChat, onPress: onNewChat });
  return (
    <View testID={ASK_TEST_IDS.error}>
      <Banner actions={actions} message={ASK_COPY.failure[failure.kind]} tone={isDailyLimit ? "info" : "error"} />
    </View>
  );
}
