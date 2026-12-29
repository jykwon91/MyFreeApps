import { useToast } from "@platform/mobile";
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
 * twice) when it can. The box clears at once, so the next note can go straight away. If the phone couldn't keep
 * it, the words come back to the box. With the outbox full, Save is refused, the words stay where they are and the
 * box says why.
 */
export function useCaptureSave(): CaptureSave {
  const { enqueue, isFull } = useOutbox();
  const { showToast } = useToast();
  const [draft, setDraft] = useState("");
  // The box as typed, read when the phone has answered (which may be after more typing).
  const latestDraft = useRef("");
  const [isRefused, setIsRefused] = useState(false);

  const changeDraft = useCallback((text: string): void => {
    latestDraft.current = text;
    setDraft(text);
  }, []);

  // The note never left the phone, so putting it back with newer words can't make a second capture.
  const putBack = useCallback(
    (text: string): void => {
      const current = latestDraft.current;
      changeDraft(current.trim() === "" ? text : `${text}\n${current}`);
    },
    [changeDraft],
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
    enqueue(text, newClientId(), new Date().toISOString()).then(
      (result) => {
        if (result === ENQUEUE_RESULT.QUEUED) {
          successHaptic();
          return;
        }
        putBack(text);
        setIsRefused(true);
        errorHaptic();
      },
      () => {
        putBack(text);
        errorHaptic();
        showToast(OUTBOX_COPY.storeFailed, "error");
      },
    );
    return true;
  }, [isFull, changeDraft, enqueue, putBack, showToast]);

  // Once notes have gone and there's room again, the refusal no longer holds.
  const refusal = isRefused && isFull ? OUTBOX_COPY.full : null;
  return { draft, changeDraft, saveDraft, refusal };
}
