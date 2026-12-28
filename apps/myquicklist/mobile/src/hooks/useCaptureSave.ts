import { useToast } from "@platform/mobile";
import { CAPTURE_COPY } from "@myquicklist/api-client/constants/copy";
import { useCaptureEntry } from "@myquicklist/api-client/hooks/useCaptureEntry";
import type { Entry } from "@myquicklist/api-client/types/entry/entry";
import { useCallback, useRef, useState } from "react";
import type { CaptureSave } from "../types/CaptureSave";
import { errorHaptic, successHaptic } from "../utils/haptics";
import { newClientId } from "../utils/newClientId";

/**
 * The Capture box's text and its saves. Save clears the box at once, so the next note can go while the
 * last is still sending. A save that fails may still have reached the server (a timeout, or a lost reply),
 * so the failed note is never folded into other words: that would make a new capture and drop the one that
 * may already exist. It keeps its own words, and so its client_id (useCaptureEntry), so trying again gets
 * that entry back instead of a duplicate. If the box is empty it goes back in the box; if newer words are
 * there it waits above the box with its own Try again.
 */
export function useCaptureSave(onSaved: (entry: Entry) => void): CaptureSave {
  const { save } = useCaptureEntry(newClientId);
  const { showToast } = useToast();
  const [draft, setDraft] = useState("");
  // The box as typed, read when a save comes back (which may be after more typing).
  const latestDraft = useRef("");
  const [failedNotes, setFailedNotes] = useState<readonly string[]>([]);
  const [retryingNotes, setRetryingNotes] = useState<ReadonlySet<string>>(new Set());

  const changeDraft = useCallback((text: string): void => {
    latestDraft.current = text;
    setDraft(text);
  }, []);

  const send = useCallback(
    async (text: string): Promise<boolean> => {
      const saved = await save(text);
      if (saved !== null) {
        setFailedNotes((notes) => notes.filter((note) => note !== text));
        successHaptic();
        onSaved(saved);
        return true;
      }
      errorHaptic();
      return false;
    },
    [save, onSaved],
  );

  const saveDraft = useCallback((): boolean => {
    const sent = latestDraft.current.trim();
    if (sent === "") return false;
    changeDraft("");
    void send(sent).then((isSaved) => {
      if (isSaved) return;
      if (latestDraft.current.trim() === "") {
        changeDraft(sent);
        showToast(CAPTURE_COPY.saveFailed, "error");
        return;
      }
      setFailedNotes((notes) => (notes.includes(sent) ? notes : [...notes, sent]));
      showToast(CAPTURE_COPY.saveFailedKept, "error");
    });
    return true;
  }, [changeDraft, send, showToast]);

  const retry = useCallback(
    (text: string): void => {
      setRetryingNotes((notes) => new Set(notes).add(text));
      void send(text).then((isSaved) => {
        setRetryingNotes((notes) => {
          const next = new Set(notes);
          next.delete(text);
          return next;
        });
        if (!isSaved) showToast(CAPTURE_COPY.saveFailedKept, "error");
      });
    },
    [send, showToast],
  );

  return { draft, changeDraft, saveDraft, failedNotes, retryingNotes, retry };
}
