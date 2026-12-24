/** The request that last wrote each person, so an Undo can tell whether anything newer has touched them since. */
const latestWrite = new Map<string, string>();

/** Called as a save starts, so a save still in flight counts as newer than the ones before it. */
export function noteWrite(personId: string, requestId: string): void {
  latestWrite.set(personId, requestId);
}

/** True while no later save has started for this person than the one with this request id. */
export function isLatestWrite(personId: string, requestId: string): boolean {
  return latestWrite.get(personId) === requestId;
}

/** Forgets every save: the next account has none of the last one's. */
export function clearPersonWrites(): void {
  latestWrite.clear();
}
