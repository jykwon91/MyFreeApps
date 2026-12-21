import { RESUME_UPLOAD_MIME_TYPES } from "@myjobhunter/api-client/constants/resumeUploadLimits";
import { useUploadResumeMutation } from "@myjobhunter/api-client/store/resumesApi";
import { resumeParsingRefusal } from "@myjobhunter/api-client/utils/resumeParsingRefusal";
import { resumeUploadProblem } from "@myjobhunter/api-client/utils/resumeUploadProblem";
import { isCancelledRequest } from "@platform/core/utils/isCancelledRequest";
import { writeOutcome } from "@platform/core/utils/writeOutcome";
import { filePart, releasePickedFile, useToast, type FileForUpload } from "@platform/mobile";
import { useEffect, useRef, useState } from "react";
import { RESUME_MESSAGES as MESSAGES } from "../../constants/resume";
import { pickDocumentFile } from "../../lib/pickDocumentFile";
import { resumeUploadFailure } from "../../lib/resumeUploadFailure";
import type { ResumeUploadControls } from "../../types/ResumeUploadControls";

/**
 * The website's resume dropzone, as the phone's file picker: a PDF, DOCX or plain text file up to
 * 25 MB, checked before it's sent. The upload list refetches once it's in, and the server reads it.
 * Held by the start panel rather than its buttons: the empty state's button and "Upload another"
 * swap when a read finishes mid-upload, and a second picker must not open from the new one.
 * A file whose upload may not have gone through (no answer, or a server failure with no reason) is
 * kept, so Retry sends it again without picking it again; the uploads list, read again after the
 * failed upload, shows whether it got there. It's let go of when discarded, replaced, sent, or the screen is left;
 * if it's being sent again, or another is being picked, as the screen goes, once that is over.
 */
export function useResumeUpload(): ResumeUploadControls {
  const { showToast } = useToast();
  const [uploadResume] = useUploadResumeMutation();
  const [uploadedId, setUploadedId] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [unsent, setUnsent] = useState<FileForUpload | null>(null);
  // The same file as `unsent`, readable from the unmount cleanup.
  const unsentRef = useRef<FileForUpload | null>(null);
  // State only blocks a second tap after a re-render. The ref blocks it immediately.
  const inFlight = useRef(false);
  const isMounted = useRef(true);

  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
      // While a task runs the kept file may be being sent again: the task lets go of it when it's over.
      if (unsentRef.current && !inFlight.current) releasePickedFile(unsentRef.current.uri);
    };
  }, []);

  function keep(file: FileForUpload | null): void {
    if (unsentRef.current && unsentRef.current !== file) releasePickedFile(unsentRef.current.uri);
    unsentRef.current = file;
    setUnsent(file);
  }

  /** For a file there's no more use for: sent, or refused. */
  function finishWith(file: FileForUpload): void {
    releasePickedFile(file.uri);
    keep(null);
  }

  async function upload(): Promise<void> {
    await guarded(pickAndSend);
  }

  async function retry(): Promise<void> {
    const file = unsentRef.current;
    if (file) await guarded(() => send(file));
  }

  async function guarded(task: () => Promise<void>): Promise<void> {
    if (inFlight.current) return;
    inFlight.current = true;
    setIsUploading(true);
    try {
      await task();
    } finally {
      inFlight.current = false;
      // Left while that ran, so there's no screen to retry a kept file from.
      if (!isMounted.current) keep(null);
      setIsUploading(false);
    }
  }

  async function pickAndSend(): Promise<void> {
    let file: FileForUpload | null;
    try {
      file = await pickDocumentFile(RESUME_UPLOAD_MIME_TYPES);
    } catch {
      showToast(MESSAGES.couldntPick, "error");
      return;
    }
    if (!file) return;
    const problem = resumeUploadProblem(file);
    if (problem) {
      releasePickedFile(file.uri);
      showToast(resumeUploadFailure(problem), "error");
      return;
    }
    await send(file);
  }

  async function send(file: FileForUpload): Promise<void> {
    const form = new FormData();
    form.append("file", filePart(file));
    try {
      const job = await uploadResume(form).unwrap();
      finishWith(file);
      setUploadedId(job.id);
      // Stored but not read (AI off for this user, or today's cap spent): say so, not "reading it now".
      const refusal = resumeParsingRefusal(job);
      if (refusal) showToast(MESSAGES.savedNotRead(file.name, refusal), "error");
      else showToast(MESSAGES.uploaded(file.name));
    } catch (error) {
      // Only a file that may not have gone through is kept, and only while there's a screen to retry it from:
      // a refusal means sending it again won't change it.
      if (writeOutcome(error) === "unknown" && isMounted.current) keep(file);
      else finishWith(file);
      // A cache reset (sign-out, account change) called it off: there's nobody left to tell.
      if (!isCancelledRequest(error)) showToast(resumeUploadFailure(null, error), "error");
    }
  }

  return { upload, isUploading, uploadedId, unsentName: unsent?.name ?? null, retry, discardUnsent: () => keep(null) };
}
