import { useToast } from "@platform/mobile";
import { useCaptureEntry } from "@myquicklist/api-client/hooks/useCaptureEntry";
import { ENQUEUE_RESULT } from "@myquicklist/api-client/constants/outbox";
import { useCallback, useRef, useState } from "react";
import { OUTBOX_COPY } from "../constants/outbox";
import { useOutbox } from "../features/outbox/useOutbox";
import type { CaptureSave } from "../types/CaptureSave";
import { errorHaptic, successHaptic } from "../utils/haptics";
import { newClientId } from "../utils/newClientId";

/**
 * The Capture box's text and its saves. Save puts the note in the phone's outbox before anything is sent, so it
 * is kept with no signal and through the app closing; the outbox sends it (always as the same capture, so never
 * twice) when it can. The box clears at once, so the next note can go straight away; offline, a screen reader
 * hears that the note is on the phone. With the outbox full, Save is refused, the words stay where they are and
 * the box says why.
 *
 * If the phone's storage can't take the note at all, it's sent straight away instead, as the website does (a
 * retry of the same words is the same capture), and a toast says the phone couldn't keep it; if that send fails
 * too, the words come back to the box.
 */
export function useCaptureSave(announce: (message: string) => void): CaptureSave {
  const { enqueue, isFull, isOnline } = useOutbox();
  const { save: sendNow } = useCaptureEntry(newClientId);
  const { showToast } = useToast();
  const [draft, setDraft] = useState("");
  // The box as typed, read when the phone has answered (which may be after more typing).
  const latestDraft = useRef("");
  const [isRefused, setIsRefused] = useState(false);

  const changeDraft = useCallback((text: string): void => {
    latestDraft.current = text;
    setDraft(text);
  }, []);

  // Words that never reached the outbox go back to the box, before any typed since.
  const putBack = useCallback(
    (text: string): void => {
      const current = latestDraft.current;
      changeDraft(current.trim() === "" ? text : `${text}\n${current}`);
    },
    [changeDraft],
  );

  const sendWithoutStore = useCallback(
    async (text: string): Promise<void> => {
      const saved = await sendNow(text);
      if (saved !== null) {
        successHaptic();
        showToast(OUTBOX_COPY.storeUnavailableSent, "success");
        return;
      }
      putBack(text);
      errorHaptic();
      showToast(OUTBOX_COPY.storeUnavailableKept, "error");
    },
    [sendNow, putBack, showToast],
  );

  const saveDraft = useCallback((): boolean => {
    const text = latestDraft.current.trim();
    if (text === "") return false;
    if (isFull) {
      setIsRefused(true);
      errorHaptic();
      return false;
    }
    setIsRefused(false);
    changeDraft("");
    // enqueue answers as soon as the note is stored, and rejects only when it wasn't.
    enqueue(text, newClientId(), new Date().toISOString()).then(
      (result) => {
        if (result === ENQUEUE_RESULT.QUEUED) {
          successHaptic();
          if (!isOnline) announce(OUTBOX_COPY.savedOffline);
          return;
        }
        putBack(text);
        setIsRefused(true);
        errorHaptic();
      },
      () => void sendWithoutStore(text),
    );
    return true;
  }, [isFull, isOnline, changeDraft, enqueue, putBack, announce, sendWithoutStore]);

  // Once notes have gone and there's room again, the refusal no longer holds.
  const refusal = isRefused && isFull ? OUTBOX_COPY.full : null;
  return { draft, changeDraft, saveDraft, refusal };
}
