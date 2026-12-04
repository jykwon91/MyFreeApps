import type { CANCELED_ERROR_NAME } from "../constants/cancelledRequests";

export type ApiError = {
  /** Set only on a request that was cancelled, which `isCancelledRequest` reads. */
  name?: typeof CANCELED_ERROR_NAME;
  status?: number;
  data: unknown;
};
