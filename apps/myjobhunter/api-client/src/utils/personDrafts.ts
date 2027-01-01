import type { OutreachDraftKind } from "../types/person/outreach-draft-kind";

interface DraftRecord {
  requestId: string;
  kind: OutreachDraftKind;
  /** True once a sheet has shown this request's failure, so it is said once and not at every opening. */
  isFailureShown: boolean;
}

/** The message each person's latest draft request is for. A mutation shared under a fixed cache key doesn't keep its arguments. */
const latestDraft = new Map<string, DraftRecord>();

/** The cache key a person's draft request is tracked under: shared by every sheet for them, and apart from any other mutation's. */
export function draftCacheKey(personId: string): string {
  return `person-draft:${personId}`;
}

/** Called as a draft is requested, so a sheet opened while it is written can say which message it is, and an older answer is known. */
export function noteDraft(personId: string, requestId: string, kind: OutreachDraftKind): void {
  latestDraft.set(personId, { requestId, kind, isFailureShown: false });
}

function recordFor(personId: string, requestId: string | undefined): DraftRecord | null {
  const latest = latestDraft.get(personId);
  return latest !== undefined && latest.requestId === requestId ? latest : null;
}

/** Which message the draft request with this id is for, or null when it isn't the person's latest one. */
export function draftKind(personId: string, requestId: string | undefined): OutreachDraftKind | null {
  return recordFor(personId, requestId)?.kind ?? null;
}

/** True when this is the person's latest request and no sheet has shown its failure yet. */
export function isFailureUnshown(personId: string, requestId: string | undefined): boolean {
  const record = recordFor(personId, requestId);
  return record !== null && !record.isFailureShown;
}

/** A sheet is showing this request's failure, so a later one needn't. */
export function markFailureShown(personId: string, requestId: string | undefined): void {
  const record = recordFor(personId, requestId);
  if (record !== null) record.isFailureShown = true;
}

/** Forgets every request: the next account has none of the last one's. */
export function clearPersonDrafts(): void {
  latestDraft.clear();
}
