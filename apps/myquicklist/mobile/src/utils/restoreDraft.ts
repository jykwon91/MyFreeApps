/** What the note box holds after a save of `failed` didn't go: the words back, ahead of anything typed since, on their own line. */
export function restoreDraft(failed: string, current: string): string {
  if (current.trim() === "") return failed;
  return `${failed}\n${current}`;
}
