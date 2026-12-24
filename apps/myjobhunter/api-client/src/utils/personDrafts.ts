import type { OutreachDraftKind } from "../types/person/outreach-draft-kind";

interface DraftRecord {
  requestId: string;
  kind: OutreachDraftKind;
  /** True once a sheet has shown or been given the answer, so a later sheet doesn't take it for newer than its own edits. */
  isSeen: boolean;
}

/** The message each person's latest draft request is for. A mutation shared under a fixed cache key doesn't keep its arguments. */
const latestDraft = new Map<string, DraftRecord>();

/** The cache key a person's draft request is tracked under: shared by every sheet for them, and apart from any other mutation's. */
export function draftCacheKey(personId: string): string {
  return `person-draft:${personId}`;
}

/** Called as a draft is requested, so a sheet opened while it is written can say which message it is. */
export function noteDraft(personId: string, requestId: string, kind: OutreachDraftKind): void {
  latestDraft.set(personId, { requestId, kind, isSeen: false });
}

function recordFor(personId: string, requestId: string | undefined): DraftRecord | null {
  const latest = latestDraft.get(personId);
  return latest !== undefined && latest.requestId === requestId ? latest : null;
}

/** Which message the draft request with this id is for, or null when it isn't the person's latest one. */
export function draftKind(personId: string, requestId: string | undefined): OutreachDraftKind | null {
  return recordFor(personId, requestId)?.kind ?? null;
}

/** Which message the request is for when no sheet has had its answer yet (it landed while none was open), else null. */
export function unseenDraftKind(personId: string, requestId: string | undefined): OutreachDraftKind | null {
  const record = recordFor(personId, requestId);
  return record !== null && !record.isSeen ? record.kind : null;
}

/** A sheet has the request's answer, so no later sheet should seed from it. */
export function markDraftSeen(personId: string, requestId: string | undefined): void {
  const record = recordFor(personId, requestId);
  if (record !== null) record.isSeen = true;
}
