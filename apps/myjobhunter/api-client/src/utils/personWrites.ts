/** The request that last wrote each person, so an Undo can tell whether anything newer has touched them since. */
const latestWrite = new Map<string, string>();
const listeners = new Set<() => void>();

function changed(): void {
  listeners.forEach((listener) => listener());
}

/** Called as a save starts, so a save still in flight counts as newer than the ones before it. */
export function noteWrite(personId: string, requestId: string): void {
  latestWrite.set(personId, requestId);
  changed();
}

/**
 * A save that failed with nothing changed (it didn't count) gives the latest-write place back to the one before it,
 * unless something newer has started since, so that one's Undo can be tried again.
 */
export function revertWrite(personId: string, failedRequestId: string, previousRequestId: string): void {
  if (latestWrite.get(personId) !== failedRequestId) return;
  latestWrite.set(personId, previousRequestId);
  changed();
}

/** True while no later save has started for this person than the one with this request id. */
export function isLatestWrite(personId: string, requestId: string): boolean {
  return latestWrite.get(personId) === requestId;
}

/** Calls `listener` whenever any person's latest write changes; returns how to stop. For `useSyncExternalStore`. */
export function subscribeWrites(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Forgets every save: the next account has none of the last one's. */
export function clearPersonWrites(): void {
  latestWrite.clear();
  changed();
}
