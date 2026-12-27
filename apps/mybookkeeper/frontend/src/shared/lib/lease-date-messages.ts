/** Under a move-in or move-out field whose text the server couldn't read as one day. */
export const UNREADABLE_DATE_FIELD_ERROR = "I can't read this as a date. Use a form like 2026-05-01 or May 1, 2026.";

/** `labels` are the fields' display names, never their raw keys. */
export function unreadableDatesMessage(labels: string[]): string {
  return `I couldn't read the date in ${labels.join(", ")}. Use a form like 2026-05-01 or May 1, 2026.`;
}
