import type { Entry } from "../types/entry/entry";
import type { SaveHandle } from "../types/entry/save-handle";

/**
 * Writes (PATCH, DELETE, categorize) per note, in the order they started.
 * RTK Query's mutation state doesn't keep a mutation's arguments, so the
 * endpoints record them here: a poll skips a note with a write in flight, and
 * a refused write undoes only the fields no later write on that note also set.
 * A finished write is kept while an earlier one on the note is still in
 * flight, since that one may yet be refused and need to know.
 */
interface SaveRecord extends SaveHandle {
  done: boolean;
}

const saves = new Map<string, SaveRecord[]>();
let nextSeq = 0;

export function beginSave(entryId: string, fields: ReadonlySet<keyof Entry>): SaveHandle {
  nextSeq += 1;
  const record: SaveRecord = { entryId, seq: nextSeq, fields, done: false };
  saves.set(entryId, [...(saves.get(entryId) ?? []), record]);
  return record;
}

export function endSave(handle: SaveHandle): void {
  const records = saves.get(handle.entryId) ?? [];
  for (const record of records) if (record.seq === handle.seq) record.done = true;
  const firstOpen = records.findIndex((record) => !record.done);
  if (firstOpen === -1) saves.delete(handle.entryId);
  else saves.set(handle.entryId, records.slice(firstOpen));
}

export function isSaving(entryId: string): boolean {
  return saves.has(entryId);
}

/** The fields `handle` set that no write started after it on the same note also sets. */
export function fieldsOnlyThisSaveSet(handle: SaveHandle): Set<keyof Entry> {
  const later = (saves.get(handle.entryId) ?? []).filter((record) => record.seq > handle.seq);
  return new Set([...handle.fields].filter((field) => !later.some((record) => record.fields.has(field))));
}
