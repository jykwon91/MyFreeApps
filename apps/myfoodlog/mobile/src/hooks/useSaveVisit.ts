import { ENQUEUE_RESULT } from "@myfoodlog/api-client/constants/outbox";
import { browserTimeZone } from "@platform/core/utils/browserTimeZone";
import { errorName, useToast } from "@platform/mobile";
import { useState } from "react";
import { LOG_VISIT_COPY } from "../constants/logVisit";
import { useOutbox } from "../features/outbox/useOutbox";
import { registerVisitNudge } from "../services/nudge/nudgeService";
import type { NudgeInput } from "../types/NudgeInput";
import type { VisitDraft } from "../types/VisitDraft";
import { draftToSubmission } from "../utils/draftToSubmission";
import { nudgeInputOf } from "../utils/nudgeInputOf";
import { signedInAccount } from "../utils/outboxAccount";

const FALLBACK_TIME_ZONE = "UTC";

interface SaveVisitOptions {
  draft: VisitDraft;
  /** The visit's own id and the moment the form was opened: made once per form, so Save pressed twice is one visit. */
  visitClientId: string;
  visitedAt: string;
  onSaved: () => void;
}

function setUpReminder(input: NudgeInput | null): void {
  if (input === null) return;
  registerVisitNudge(input).catch((error: unknown) => console.warn("Couldn't set a reminder for this visit", errorName(error)));
}

/**
 * Saves the visit on the phone, which is instant and needs no signal: it goes in the outbox, whole, before anything is
 * sent, and syncs from there. Says which of "saved" and "saved on this phone" it was by the network the phone reports.
 */
export function useSaveVisit({ draft, visitClientId, visitedAt, onSaved }: SaveVisitOptions) {
  const { enqueueVisit, isOnline } = useOutbox();
  const { showToast } = useToast();
  const [isSaving, setIsSaving] = useState(false);

  async function save(): Promise<void> {
    setIsSaving(true);
    try {
      const submission = draftToSubmission(draft, {
        account: signedInAccount(),
        savedAt: new Date().toISOString(),
        visitedAt,
        timeZone: browserTimeZone() ?? FALLBACK_TIME_ZONE,
        visitClientId,
      });
      const result = await enqueueVisit(submission);
      if (result === ENQUEUE_RESULT.FULL) {
        showToast(LOG_VISIT_COPY.outboxFull, "error");
        return;
      }
      showToast(isOnline ? LOG_VISIT_COPY.savedOnline : LOG_VISIT_COPY.savedOffline, "success");
      // After the save is safe: a reminder that can't be set must never cost the owner a visit.
      setUpReminder(nudgeInputOf(draft, visitClientId, new Date()));
      onSaved();
    } catch {
      showToast(LOG_VISIT_COPY.storeUnavailable, "error");
    } finally {
      setIsSaving(false);
    }
  }

  return { isSaving, save };
}
