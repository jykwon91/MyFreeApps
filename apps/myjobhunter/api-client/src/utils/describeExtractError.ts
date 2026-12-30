import { isNoResponse } from "@platform/core/utils/isNoResponse";
import { JOB_ANALYSIS_NO_CONNECTION } from "../constants/jobAnalysis";
import { rateLimitedMessage } from "./rateLimitedMessage";

/**
 * What to say when reading a job-posting link failed for a reason other than a sign-in wall.
 * POST /applications/extract-from-url answers 504 (timed out), 502 (upstream or AI failure),
 * 429 (rate limited), 400 (malformed URL) or 403 (AI refused: off, not open to this user, or a spent
 * daily cap, said in the server's words by rateLimitedMessage). No answer at all (offline, dropped, timed out) says so.
 */
export function describeExtractError(err: unknown): string {
  if (isNoResponse(err)) return JOB_ANALYSIS_NO_CONNECTION;
  const rateLimited = rateLimitedMessage(err, "jobPosting");
  if (rateLimited) return rateLimited;
  if (typeof err === "object" && err !== null) {
    const { status } = err as { status?: unknown };
    if (status === 504) return "The page took too long to load. Try again or paste the description text.";
    if (status === 502) return "Couldn't extract the job description from that page. Paste the description text instead.";
    if (status === 400) return "That URL doesn't look right. Make sure it starts with http:// or https://.";
  }
  return "Couldn't fetch that URL. Paste the description text instead.";
}
