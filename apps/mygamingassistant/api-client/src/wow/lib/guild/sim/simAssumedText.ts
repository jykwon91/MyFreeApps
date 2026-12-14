/**
 * The runner's wording of what a line takes for granted, read as a sentence under an "assumed" heading:
 * "assumed rate: 1 proc a minute (...)" as "Rate taken as 1 proc a minute (...)".
 */
export function simAssumedText(assumption: string): string {
  const text = assumption.replace(/^assumed rate: /, "rate taken as ").replace(/^assumed: /, "");
  return text.charAt(0).toUpperCase() + text.slice(1);
}
