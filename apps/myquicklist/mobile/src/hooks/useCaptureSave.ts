import { useToast } from "@platform/mobile";
import { ENQUEUE_RESULT } from "@myquicklist/api-client/constants/outbox";
import { useCaptureEntryMutation } from "@myquicklist/api-client/store/entriesApi";
import type { EntryCreateRequest } from "@myquicklist/api-client/types/entry/entry-create-request";
import { useCallback, useRef, useState } from "react";
import { OUTBOX_COPY } from "../constants/outbox";
import { useOutbox } from "../features/outbox/useOutbox";
import type { CaptureSave } from "../types/CaptureSave";
import type { PendingCapture } from "../types/PendingCapture";
import { errorHaptic, successHaptic } from "../utils/haptics";
import { newClientId } from "../utils/newClientId";

/**
 * The Capture box's text and its saves. Save puts the note in the phone's outbox before anything is sent, so it
 * is kept with no signal and through the app closing; the outbox sends it (always as the same capture, so never
 * twice) when it can. The words stay in the box, which takes no typing, only until the note is stored (a moment),
 * then the box clears; offline, a screen reader hears that the note is on the phone. With the outbox full, Save
 * is refused, the words stay and the box says why.
 *
 * If the phone can't store the note, it's sent straight away instead, the words still in the box and Save saying
 * "Saving…" until the server answers, and a toast says the phone couldn't keep it. One capture belongs to the words
 * until it's stored or the server confirms it: saving the same words again, by either path, sends that capture
 * (same client_id and capture time), so a send whose answer was lost is never a second note. Changing the words
 * makes a new capture.
 */
export function useCaptureSave(announce: (message: string) => void): CaptureSave {
  const { enqueue, isFull, isOnline } = useOutbox();
  const [capture] = useCaptureEntryMutation();
  const { showToast } = useToast();
  const [draft, setDraft] = useState("");
  const [isLocked, setIsLocked] = useState(false);
  const [isSendingNow, setIsSendingNow] = useState(false);
  const [isRefused, setIsRefused] = useState(false);
  const isBusy = useRef(false);
  const pending = useRef<PendingCapture | null>(null);

  const changeDraft = useCallback((text: string): void => {
    if (isBusy.current) return;
    if (pending.current !== null && pending.current.text !== text.trim()) pending.current = null;
    setDraft(text);
  }, []);

  const finish = useCallback((clearBox: boolean): void => {
    isBusy.current = false;
    setIsLocked(false);
    setIsSendingNow(false);
    if (clearBox) {
      pending.current = null;
      setDraft("");
    }
  }, []);

  const sendNow = useCallback(
    async (request: EntryCreateRequest): Promise<void> => {
      setIsSendingNow(true);
      try {
        await capture(request).unwrap();
      } catch {
        finish(false);
        errorHaptic();
        showToast(OUTBOX_COPY.storeUnavailableKept, "error");
        return;
      }
      finish(true);
      successHaptic();
      showToast(OUTBOX_COPY.storeUnavailableSent, "success");
    },
    [capture, finish, showToast],
  );

  const saveDraft = useCallback((): boolean => {
    const text = draft.trim();
    if (text === "" || isBusy.current) return false;
    if (isFull) {
      setIsRefused(true);
      errorHaptic();
      return false;
    }
    setIsRefused(false);
    const kept = pending.current;
    const request: EntryCreateRequest =
      kept !== null && kept.text === text ? kept.request : { text, client_id: newClientId(), captured_at: new Date().toISOString() };
    pending.current = { text, request };
    isBusy.current = true;
    setIsLocked(true);
    // enqueue answers as soon as the note is stored, and rejects only when it wasn't.
    enqueue(request.text, request.client_id, request.captured_at).then(
      (result) => {
        if (result === ENQUEUE_RESULT.QUEUED) {
          finish(true);
          successHaptic();
          if (!isOnline) announce(OUTBOX_COPY.savedOffline);
          return;
        }
        finish(false);
        setIsRefused(true);
        errorHaptic();
      },
      () => void sendNow(request),
    );
    return true;
  }, [draft, isFull, isOnline, enqueue, announce, finish, sendNow]);

  // Once notes have gone and there's room again, the refusal no longer holds.
  const refusal = isRefused && isFull ? OUTBOX_COPY.full : null;
  return { draft, changeDraft, saveDraft, refusal, isLocked, isSendingNow };
}
