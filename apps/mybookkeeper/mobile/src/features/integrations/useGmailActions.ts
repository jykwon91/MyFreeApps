import {
  useCancelGmailSyncMutation,
  useDisconnectGmailMutation,
  useExtractAllMutation,
  useRetryAllFailedMutation,
  useSyncGmailMutation,
} from "@mybookkeeper/api-client/store/integrationsApi";
import { useToast } from "@platform/mobile";
import { INTEGRATIONS_MESSAGES as MESSAGES } from "../../constants/integrations";
import { useWrite } from "../../lib/useWrite";
import { actionFailureCopy } from "../../lib/writeFailureCopy";
import type { IntegrationActions } from "../../types/IntegrationActions";
import { requireAiPermission } from "../aiPermission/requireAiPermission";
import { runWrite } from "../../lib/runWrite";

const SYNC_COPY = actionFailureCopy("start the sync", { checkFirst: "Pull down to see whether a sync started" }, {
  invalid: "I couldn't find the Gmail label you're filtering by. Change or clear it, then try again.",
  other: "I couldn't start the sync. Pull down to see whether Gmail needs reconnecting, then try again.",
});
const CANCEL_COPY = actionFailureCopy("cancel the sync", "safe");
const DISCONNECT_COPY = actionFailureCopy("disconnect Gmail", "safe", { gone: "Gmail was already disconnected. Pull down to refresh." });
const EXTRACT_COPY = actionFailureCopy("start reading those emails", { checkFirst: "Pull down to see whether they started" });
const RETRY_ALL_COPY = actionFailureCopy("retry the failed items", "safe");

/** These send email to Claude, so without permission they open the permission screen and do nothing else. */
function whenPermitted(run: () => Promise<boolean>): () => Promise<boolean> {
  return async () => requireAiPermission() && run();
}

/** Everything the Gmail card can ask the server to do, each with its own busy state and outcome toast. */
export function useGmailActions(): IntegrationActions {
  const { showToast } = useToast();
  const [syncGmail] = useSyncGmailMutation();
  const [cancelGmailSync] = useCancelGmailSyncMutation();
  const [disconnectGmail] = useDisconnectGmailMutation();
  const [extractAll] = useExtractAllMutation();
  const [retryAllFailed] = useRetryAllFailedMutation();
  const sync = useWrite();
  const cancel = useWrite();
  const disconnect = useWrite();
  const extract = useWrite();
  const retryAll = useWrite();

  return {
    sync: {
      isBusy: sync.isBusy,
      run: whenPermitted(() => runWrite(sync, showToast, SYNC_COPY, () => syncGmail().unwrap(), { success: () => MESSAGES.syncStarted })),
    },
    cancel: {
      isBusy: cancel.isBusy,
      run: (syncLogId) =>
        runWrite(cancel, showToast, CANCEL_COPY, () => cancelGmailSync(syncLogId === undefined ? undefined : { sync_log_id: syncLogId }).unwrap(), { success: () => MESSAGES.cancelled }),
    },
    disconnect: {
      isBusy: disconnect.isBusy,
      run: () => runWrite(disconnect, showToast, DISCONNECT_COPY, () => disconnectGmail().unwrap(), { success: () => MESSAGES.disconnected }),
    },
    extractAll: {
      isBusy: extract.isBusy,
      run: whenPermitted(() => {
        let count = 0;
        return runWrite(
          extract,
          showToast,
          EXTRACT_COPY,
          async () => {
            count = (await extractAll().unwrap()).count;
          },
          { success: () => MESSAGES.extracting(count) },
        );
      }),
    },
    retryAll: {
      isBusy: retryAll.isBusy,
      run: whenPermitted(() => runWrite(retryAll, showToast, RETRY_ALL_COPY, () => retryAllFailed().unwrap(), { success: () => MESSAGES.retriedAll })),
    },
  };
}
