import { useDismissEmailQueueItemMutation, useRetryQueueItemMutation } from "@mybookkeeper/api-client/store/integrationsApi";
import { useToast } from "@platform/mobile";
import { INTEGRATIONS_MESSAGES as MESSAGES } from "../../constants/integrations";
import { gatedByAiPermission } from "../aiPermission/requireAiPermission";
import { useWrite } from "../../lib/useWrite";
import { actionFailureCopy } from "../../lib/writeFailureCopy";
import type { QueueItemActions } from "../../types/QueueItemActions";
import { runWrite } from "../../lib/runWrite";

const RETRY_COPY = actionFailureCopy("retry that email", { checkFirst: "Pull down to see whether it's being read again" }, { gone: "That email is no longer in the queue. Pull down to refresh." });
const DISMISS_COPY = actionFailureCopy("dismiss that email", "safe", { gone: "That email was already dismissed. Pull down to refresh." });

export function useQueueItemActions(itemId: string): QueueItemActions {
  const { showToast } = useToast();
  const [retryItem] = useRetryQueueItemMutation();
  const [dismissItem] = useDismissEmailQueueItemMutation();
  const retry = useWrite();
  const dismiss = useWrite();

  return {
    // Retrying puts the email back in line for Claude to read, so it asks first.
    retry: { isBusy: retry.isBusy, run: gatedByAiPermission(() => runWrite(retry, showToast, RETRY_COPY, () => retryItem(itemId).unwrap(), { success: () => MESSAGES.itemRetried })) },
    dismiss: { isBusy: dismiss.isBusy, run: () => runWrite(dismiss, showToast, DISMISS_COPY, () => dismissItem(itemId).unwrap(), { success: () => MESSAGES.dismissed }) },
  };
}
