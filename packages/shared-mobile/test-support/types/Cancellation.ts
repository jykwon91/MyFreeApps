/** A request's abort, as the fake server watches it. */
export interface Cancellation {
  /** Rejects as a real request does when the caller aborts it; never settles for a request with no signal. */
  rejected: Promise<never>;
  /** Stops listening once the request has its answer. */
  dispose: () => void;
}
