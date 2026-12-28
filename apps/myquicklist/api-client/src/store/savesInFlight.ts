/**
 * Notes with a write (PATCH, DELETE, categorize) still waiting on the server,
 * counted per note id. RTK Query's mutation state doesn't keep a mutation's
 * arguments, so the endpoints count here: a poll skips these notes, since the
 * write's answer is what settles them.
 */
const inFlight = new Map<string, number>();

export function beginSave(entryId: string): void {
  inFlight.set(entryId, (inFlight.get(entryId) ?? 0) + 1);
}

export function endSave(entryId: string): void {
  const left = (inFlight.get(entryId) ?? 1) - 1;
  if (left <= 0) inFlight.delete(entryId);
  else inFlight.set(entryId, left);
}

export function isSaving(entryId: string): boolean {
  return inFlight.has(entryId);
}
