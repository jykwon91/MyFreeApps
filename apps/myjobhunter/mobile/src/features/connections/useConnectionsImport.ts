import { LINKEDIN_CONNECTION_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/linkedInConnectionMessages";
import { useImportLinkedInConnectionsMutation } from "@myjobhunter/api-client/store/linkedinConnectionsApi";
import { formatFileSize } from "@platform/core/utils/fileSize";
import { isCancelledRequest } from "@platform/core/utils/isCancelledRequest";
import { writeOutcome } from "@platform/core/utils/writeOutcome";
import { filePart, releasePickedFile, useToast, type FileForUpload } from "@platform/mobile";
import { useEffect, useRef, useState } from "react";
import { CONNECTIONS_IMPORT_CACHE_KEY, PHONE_CONNECTIONS_MESSAGES as PHONE } from "../../constants/connections";
import { connectionsFileProblem } from "../../lib/connectionsFileProblem";
import { connectionsImportFailure } from "../../lib/connectionsImportFailure";
import { pickDocumentFile } from "../../lib/pickDocumentFile";
import type { ConnectionsImportControls } from "../../types/ConnectionsImportControls";
import type { ConnectionsImportOptions } from "../../types/ConnectionsImportOptions";
import type { ConnectionsImportStep } from "../../types/ConnectionsImportStep";

// The picker is asked for every kind of file: phones disagree on a CSV's type, so the name decides, after the pick.
const ANY_FILE = ["*/*"];

/**
 * LinkedIn's connections export, picked from the phone and sent to the user's own account, checked before it is sent.
 * An import replaces the earlier one all or nothing, so a file sent again is safe, and one whose answer was lost is kept
 * for that. Nothing is kept past that: the phone's copy of the file is let go of once it is sent, refused, cancelled or
 * the screen is left (after the send ends, if one is running). Leaving the screen doesn't stop a send: it still lands, and says so.
 * One tap at a time: the ref blocks a second immediately, where state only does once the screen redraws.
 * A send is tracked under a fixed cache key, which outlives this screen: People opened again while one still runs shows
 * it as running, so nothing (Delete, Replace, a second import) can start beside it.
 */
export function useConnectionsImport({ replacesEarlier }: ConnectionsImportOptions): ConnectionsImportControls {
  const { showToast } = useToast();
  const [sendFile, { isLoading: isSending }] = useImportLinkedInConnectionsMutation({ fixedCacheKey: CONNECTIONS_IMPORT_CACHE_KEY });
  const [ownStep, setStep] = useState<ConnectionsImportStep>({ kind: "idle" });
  const [problem, setProblem] = useState<string | null>(null);
  const [skipped, setSkipped] = useState<number | null>(null);
  const [isPicking, setIsPicking] = useState(false);
  const fileRef = useRef<FileForUpload | null>(null);
  const inFlight = useRef(false);
  const isMounted = useRef(true);
  // Read after the picker closes, when the earlier import may have loaded or gone since the tap.
  const replaces = useRef(replacesEarlier);
  useEffect(() => {
    replaces.current = replacesEarlier;
  }, [replacesEarlier]);
  // A send started by an earlier visit to this screen is still on the server's side: it is running here too, by name unknown.
  const step: ConnectionsImportStep = isSending && ownStep.kind !== "importing" ? { kind: "importing", name: null } : ownStep;

  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
      // A send running holds the file: it lets go of it when it ends.
      if (fileRef.current && !inFlight.current) releasePickedFile(fileRef.current.uri);
    };
  }, []);

  function keep(file: FileForUpload | null): void {
    if (fileRef.current && fileRef.current !== file) releasePickedFile(fileRef.current.uri);
    fileRef.current = file;
  }

  async function pick(): Promise<void> {
    if (inFlight.current) return;
    inFlight.current = true;
    // Cleared first, so the same refusal for another file is a change again and is read out again.
    setProblem(null);
    setIsPicking(true);
    try {
      let picked: FileForUpload | null;
      try {
        picked = await pickDocumentFile(ANY_FILE);
      } catch {
        if (isMounted.current) setProblem(PHONE.couldntPick);
        return;
      }
      // Backing out of the picker leaves things as they were.
      if (!picked) return;
      // The screen went while the picker was up, so nothing else would let go of this one.
      if (!isMounted.current) {
        releasePickedFile(picked.uri);
        return;
      }
      const refusal = connectionsFileProblem(picked);
      if (refusal) {
        releasePickedFile(picked.uri);
        setProblem(refusal);
        return;
      }
      setProblem(null);
      keep(picked);
      if (replaces.current) {
        setStep({ kind: "ready", name: picked.name, sizeText: picked.size == null ? "" : formatFileSize(picked.size) });
        return;
      }
      await send(picked);
    } finally {
      inFlight.current = false;
      // Left while the picker was up: the file kept before it has no screen to be sent from.
      if (!isMounted.current) keep(null);
      else setIsPicking(false);
    }
  }

  async function confirm(): Promise<void> {
    const file = fileRef.current;
    if (!file || inFlight.current) return;
    inFlight.current = true;
    try {
      await send(file);
    } finally {
      inFlight.current = false;
    }
  }

  async function send(file: FileForUpload): Promise<void> {
    const form = new FormData();
    form.append("file", filePart(file));
    setProblem(null);
    setSkipped(null);
    setStep({ kind: "importing", name: file.name });
    try {
      const result = await sendFile(form).unwrap();
      keep(null);
      // Said even when the screen is gone: the import happened, and the lists it changed are reloading.
      showToast(MESSAGES.imported(result.imported, result.skipped));
      if (isMounted.current) {
        setSkipped(result.skipped);
        setStep({ kind: "idle" });
      }
    } catch (error) {
      const message = connectionsImportFailure(error);
      const mayHaveLanded = writeOutcome(error) === "unknown" && !isCancelledRequest(error);
      // Kept to send again, but only while there's a screen to do it from. The summary and the people are read again from the
      // server whether or not it answered (a failed mutation invalidates its tags too), so a lost answer shows what landed.
      if (!mayHaveLanded || !isMounted.current) keep(null);
      if (!isMounted.current) {
        // The screen that would have shown it is gone, and the card now open (if any) only knew a send was running.
        if (message !== null) showToast(mayHaveLanded ? `${message} ${PHONE.chooseAgainAfterLeaving}` : message, "error");
        return;
      }
      if (mayHaveLanded) {
        setProblem(message);
        setStep({ kind: "unsent", name: file.name });
        return;
      }
      setProblem(message);
      setStep({ kind: "idle" });
    }
  }

  function cancel(): void {
    if (inFlight.current) return;
    keep(null);
    setProblem(null);
    setStep({ kind: "idle" });
  }

  return { step, problem, skipped, isPicking, isBusy: isPicking || step.kind === "importing", pick, confirm, cancel };
}
