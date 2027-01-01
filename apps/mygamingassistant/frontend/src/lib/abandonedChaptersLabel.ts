/** "1 chapter abandoned" / "3 chapters abandoned": a sync gave up on chapters that kept failing. */
export function abandonedChaptersLabel(count: number): string {
  return `${count} ${count === 1 ? "chapter" : "chapters"} abandoned`;
}
