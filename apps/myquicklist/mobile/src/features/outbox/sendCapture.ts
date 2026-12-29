import { SEND_OUTCOME } from "@myquicklist/api-client/constants/outbox";
import { entriesApi } from "@myquicklist/api-client/store/entriesApi";
import type { OutboxEntry } from "@myquicklist/api-client/types/outbox/outbox-entry";
import type { SendOutcome } from "@myquicklist/api-client/types/outbox/send-outcome";
import { apiErrorParts } from "@myquicklist/api-client/utils/apiErrorParts";
import { failureOutcome } from "@myquicklist/api-client/utils/failureOutcome";
import { outboxRetryAfterMs } from "@myquicklist/api-client/utils/outboxRetryAfterMs";
import type { AppDispatch } from "../../lib/store";

/**
 * One outbox note sent as POST /entries, through the capture mutation, so "Just captured" shows it on its way and
 * swaps in the server's copy by client_id. Its words never reach a log: only what the answer means comes back.
 */
export function sendCaptureWith(dispatch: AppDispatch, now: () => number): (entry: OutboxEntry) => Promise<SendOutcome> {
  return async (entry) => {
    const request = { text: entry.text, client_id: entry.client_id, captured_at: entry.captured_at };
    try {
      const saved = await dispatch(entriesApi.endpoints.captureEntry.initiate(request)).unwrap();
      return { kind: SEND_OUTCOME.SENT, entry: saved };
    } catch (error) {
      const { status, retryAfter } = apiErrorParts(error);
      return failureOutcome(status, outboxRetryAfterMs(retryAfter, now()));
    }
  };
}
