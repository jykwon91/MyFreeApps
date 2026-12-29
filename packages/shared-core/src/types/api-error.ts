import type { CANCELED_ERROR_NAME } from "../constants/cancelledRequests";

export type ApiError = {
  /** Set only on a request that was cancelled, which `isCancelledRequest` reads. */
  name?: typeof CANCELED_ERROR_NAME;
  status?: number;
  data: unknown;
  /** The response's Retry-After header, as sent (seconds or an HTTP date), when it had one: a 429 or 503 says when to come back. */
  retryAfter?: string;
};
