import type { VisitSubmission } from "@myfoodlog/api-client/types/outbox/visit-submission";
import type { VisitDraft } from "../types/VisitDraft";
import type { DraftSubmissionContext } from "../types/DraftSubmissionContext";
import { noteText, singleLine } from "./controlCharacters";

/**
 * What one Save puts on the phone, from the form. A note of only spaces is no note. The place must be chosen, which
 * the Save button enforces; a draft without one is a bug.
 */
export function draftToSubmission(draft: VisitDraft, context: DraftSubmissionContext): VisitSubmission {
  if (draft.place === null) throw new Error("A visit needs a place");
  const notes = noteText(draft.notes);
  return {
    account: context.account,
    captured_at: context.savedAt,
    place: draft.place.kind === "saved" ? { kind: "server", place_id: draft.place.place.id } : { kind: "new", request: draft.place.request },
    visit: {
      client_id: context.visitClientId,
      visited_at: context.visitedAt,
      local_tz: context.timeZone,
      left_at: null,
      reaction: draft.reaction,
      would_return: draft.wouldReturn,
      notes: notes === "" ? null : notes,
    },
    dishes: draft.dishes.map((dish) => ({ ...dish, name: singleLine(dish.name) })),
    photos: draft.photos,
  };
}
