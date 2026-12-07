/** A failure the app handled but someone should hear about: a stable `code` to group them by, and what went wrong. */
export interface WowProblem {
  code: string;
  description: string;
  /** What to look at: ids, sizes. Never a person's data. */
  detail?: string;
}
