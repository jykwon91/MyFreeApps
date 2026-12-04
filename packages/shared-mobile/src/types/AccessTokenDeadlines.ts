/** Times, in the phone's own milliseconds, for an access token it holds. */
export interface AccessTokenDeadlines {
  /** From here on it should be replaced. */
  renewAt: number;
  /** From here on it can't be sent: it may run out on the way. */
  usableUntil: number;
}
