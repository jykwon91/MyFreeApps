import type { NudgeInput } from "../types/NudgeInput";
import type { VisitDraft } from "../types/VisitDraft";

/**
 * What a reminder is made from, out of the visit just saved: where the restaurant is (its own record's position, never
 * the phone's; a place typed in has none) and whether the owner said never to remind about it. Null with no place.
 */
export function nudgeInputOf(draft: VisitDraft, visitClientId: string, loggedAt: Date): NudgeInput | null {
  if (draft.place === null) return null;
  const place = draft.place.kind === "saved" ? draft.place.place : draft.place.request;
  const { lat, lng } = place;
  return {
    visitClientId,
    loggedAt,
    placeCoordinates: lat !== null && lng !== null ? { latitude: lat, longitude: lng } : null,
    neverNudge: draft.place.kind === "saved" ? draft.place.place.never_nudge : false,
  };
}
