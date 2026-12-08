/** A write to the route's parameters that the route hasn't drawn yet: the keys it set, and the whole query once it is applied. */
export interface PendingParamsWrite {
  patch: Record<string, string | undefined>;
  query: URLSearchParams;
}
