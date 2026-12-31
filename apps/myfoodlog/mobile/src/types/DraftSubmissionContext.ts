/** What a draft doesn't know about itself when it is saved: who, when, where on the clock, and its own id. */
export interface DraftSubmissionContext {
  account: string;
  /** When the owner pressed Save. */
  savedAt: string;
  /** When the owner sat down: when the form was opened. */
  visitedAt: string;
  /** The IANA zone of the phone's clock. */
  timeZone: string;
  visitClientId: string;
}
