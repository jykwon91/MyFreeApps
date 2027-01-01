export interface FakeReply {
  status: number;
  data?: unknown;
  /** Response headers, such as Retry-After. */
  headers?: Record<string, string>;
}
