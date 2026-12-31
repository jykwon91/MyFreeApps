/** What kind of error it was ("SQLiteError"), never its message: a message could carry a note's words. */
export function errorName(error: unknown): string {
  return error instanceof Error ? error.name : typeof error;
}
