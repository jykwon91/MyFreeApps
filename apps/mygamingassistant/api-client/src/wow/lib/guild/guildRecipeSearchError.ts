import { CANCELED_ERROR_NAME } from "@platform/core/constants/cancelledRequests";
import { isCancel } from "axios";
import { readHttpError, parseRetryAfter } from "../featureRequests/submitFailure";
import type { GuildRecipeSearchError } from "../../types/guild/guildRecipeSearchError";

/** A failed recipe search request (an axios rejection) as the query's error: its status and body, and the Retry-After the shared base query leaves out. */
export function guildRecipeSearchError(err: unknown, now: number = Date.now()): GuildRecipeSearchError {
  // Named as the shared base query names it, so `isCancelledRequest` can tell a search called off from one that failed.
  if (isCancel(err)) return { name: CANCELED_ERROR_NAME, status: undefined, data: err.message, retryAfterSeconds: null };
  const { status, retryAfter } = readHttpError(err);
  const data: unknown = (err as { response?: { data?: unknown } } | null)?.response?.data ?? (err as { message?: unknown } | null)?.message;
  return { status, data, retryAfterSeconds: parseRetryAfter(retryAfter, now) };
}
