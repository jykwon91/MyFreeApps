/** What `POST /people/{id}/draft` returns. The text is already saved on the person. */
export interface OutreachDraft {
  text: string;
  length: number;
  /** A cap for a connection note; the length aimed for in a follow-up. */
  limit: number;
}
