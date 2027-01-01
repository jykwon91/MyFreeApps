import { entriesApi } from "@myquicklist/api-client/store/entriesApi";
import type { Entry } from "@myquicklist/api-client/types/entry/entry";
import { apiErrorParts } from "@myquicklist/api-client/utils/apiErrorParts";
import { entryPayloadOf } from "@myquicklist/api-client/utils/entryOutbox";
import { outboxRetryAfterMs } from "@myquicklist/api-client/utils/outboxRetryAfterMs";
import { SEND_OUTCOME } from "@platform/core/constants/outbox";
import type { OutboxRow } from "@platform/core/types/outbox/outbox-row";
import type { SendOutcome } from "@platform/core/types/outbox/send-outcome";
import { failureOutcome } from "@platform/core/utils/failureOutcome";
import type { AppDispatch } from "../../lib/store";

/**
 * One outbox note sent as POST /entries, through the capture mutation, so "Just captured" shows it on its way and
 * swaps in the server's copy by client_id. Its words never reach a log: only what the answer means comes back. A row
 * that doesn't hold a note's words is one the server would never take: refused for good, not retried.
 */
export function sendCaptureWith(dispatch: AppDispatch, now: () => number): (row: OutboxRow) => Promise<SendOutcome<Entry>> {
  return async (row) => {
    const payload = entryPayloadOf(row);
    if (payload === null) return { kind: SEND_OUTCOME.POISON };
    const request = { text: payload.text, client_id: row.client_id, captured_at: row.captured_at };
    try {
      const saved = await dispatch(entriesApi.endpoints.captureEntry.initiate(request)).unwrap();
      return { kind: SEND_OUTCOME.SENT, result: saved };
    } catch (error) {
      const { status, retryAfter } = apiErrorParts(error);
      return failureOutcome(status, outboxRetryAfterMs(retryAfter, now()));
    }
  };
}
