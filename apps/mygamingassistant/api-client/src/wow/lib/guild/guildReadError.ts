import { CANCELED_ERROR_NAME } from "@platform/core/constants/cancelledRequests";
import { isCancel } from "axios";
import { retryAfterSeconds } from "@platform/core/utils/retryAfterSeconds";
import { readHttpError } from "../http/httpError";
import type { GuildReadError } from "../../types/guild/guildReadError";

/** A failed guild read request (an axios rejection) as the query's error: its status and body, and the Retry-After the shared base query leaves out. */
export function guildReadError(err: unknown, now: number = Date.now()): GuildReadError {
  // Named as the shared base query names it, so `isCancelledRequest` can tell a search called off from one that failed.
  if (isCancel(err)) return { name: CANCELED_ERROR_NAME, status: undefined, data: err.message, retryAfterSeconds: null };
  const { status, retryAfter } = readHttpError(err);
  const data: unknown = (err as { response?: { data?: unknown } } | null)?.response?.data ?? (err as { message?: unknown } | null)?.message;
  return { status, data, retryAfterSeconds: retryAfterSeconds(retryAfter, now) };
}
