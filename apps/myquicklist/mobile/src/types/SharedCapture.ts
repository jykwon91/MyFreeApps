/** A note the Share extension left in the drop box, after the app has checked every field of it (version 1). */
export interface SharedCapture {
  v: 1;
  /** Lowercase UUID: the note's client_id, which the server dedupes a resend by. */
  client_id: string;
  /** ISO 8601, as `Date.toISOString` writes it. */
  captured_at: string;
  /** Which sign-in the extension wrote it under: the app drops a note written under another. */
  ownerId: string;
  /** Without C0 control characters other than newline, carriage return and tab; never empty. */
  text: string;
}
