/** Data loaded when a page opens. After a failure, `retry` runs the loader again; `retrying` is true until it settles. */
export type RetryableLoad<T> =
  | { status: "loading" }
  | { status: "ready"; data: T }
  | { status: "error"; retry: () => void; retrying: boolean };
