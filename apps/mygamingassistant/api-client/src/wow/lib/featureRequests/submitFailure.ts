/**
 * What the form says when `POST /api/wow/feature-requests` fails.
 *
 * 503 (`feature_requests_unavailable`, `feature_inbox_full`) — paused; 429 — the per-address limit, with
 * Retry-After when the server sends one; Turnstile's `captcha_*` codes — redo the human check; 400/422 — too
 * short to understand; no answer at all (offline, timeout) — network; anything else — server.
 */
import { SUBMIT_PROBLEM } from "../../data/featureRequests/suggestCopy";
import { retryAfterSeconds } from "@platform/core/utils/retryAfterSeconds";
import { readHttpError } from "../http/httpError";
import type { SubmitFailure } from "../../types/featureRequests/submitFailure";

const UNAVAILABLE_STATUS = 503;
const RATE_LIMITED_STATUS = 429;
const BAD_INPUT_STATUSES: ReadonlySet<number> = new Set([400, 422]);
/** platform_shared's Turnstile dependency details all start with "captcha" (incl. "Captcha token required"). */
const HUMAN_CHECK_DETAIL = /^captcha/i;

export function submitFailureFrom(err: unknown, now: number = Date.now()): SubmitFailure {
  const { status, detail, retryAfter } = readHttpError(err);
  const failure = (kind: SubmitFailure["kind"]): SubmitFailure => ({ kind, retryAfterSeconds: null });
  if (status === undefined) return failure(SUBMIT_PROBLEM.network);
  if (status === RATE_LIMITED_STATUS) {
    return { kind: SUBMIT_PROBLEM.rateLimited, retryAfterSeconds: retryAfterSeconds(retryAfter, now) };
  }
  if (status === UNAVAILABLE_STATUS) return failure(SUBMIT_PROBLEM.unavailable);
  if (detail !== null && HUMAN_CHECK_DETAIL.test(detail)) return failure(SUBMIT_PROBLEM.humanCheck);
  if (BAD_INPUT_STATUSES.has(status)) return failure(SUBMIT_PROBLEM.tooShort);
  return failure(SUBMIT_PROBLEM.server);
}
