import { RESUME_PARSING_REFUSALS } from "../constants/resumeParsingRefusals";
import type { ResumeUploadJob } from "../types/resume-upload-job/resume-upload-job";

/**
 * Why a stored resume was not read, when the server kept it on purpose (AI off for this user, or the
 * daily cap spent); null for a job that is queued, was read, or failed for any other reason.
 */
export function resumeParsingRefusal(job: Pick<ResumeUploadJob, "status" | "error_message">): string | null {
  if (job.status !== "failed" || job.error_message === null) return null;
  return RESUME_PARSING_REFUSALS.includes(job.error_message) ? job.error_message : null;
}
