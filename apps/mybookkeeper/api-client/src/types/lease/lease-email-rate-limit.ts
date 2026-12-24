/** A lease email refused for its per-lease or per-user allowance, and how long until a send can go. */
export interface LeaseEmailRateLimit {
  /** From the 429 body; null when the server sent none. */
  retryAfterSeconds: number | null;
}
