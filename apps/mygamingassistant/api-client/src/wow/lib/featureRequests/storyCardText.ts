import { SUGGEST_UI } from "../../data/featureRequests/suggestUiCopy";
import { FEASIBILITY_CHIP } from "../../data/featureRequests/featureRequestLabels";
import { playersAskedLabel } from "./featureRequestFormat";
import type { PublicStory } from "../../types/featureRequests/publicStory";
import type { StoryText } from "../../types/featureRequests/storyText";

/** The story has criteria or follow-ups to show behind "Show more". */
export function storyHasDetails(story: Pick<StoryText, "acceptance_criteria" | "follow_ups">): boolean {
  return story.acceptance_criteria.length > 0 || story.follow_ups.length > 0;
}

/** The card says why an idea can't be built as asked. */
export function showsFeasibilityNote(story: Pick<StoryText, "feasibility" | "feasibility_note">): boolean {
  return FEASIBILITY_CHIP[story.feasibility] !== null && story.feasibility_note !== null;
}

/** The lead-in to the operator's note: a story that won't be built says why, any other is a plain note. */
export function operatorNoteLead(status: PublicStory["status"]): string {
  return status === "not_planned" ? SUGGEST_UI.noteWhy : SUGGEST_UI.note;
}

/** What a screen reader says for a story's "Me too": the action, the count and which story. */
export function meTooAccessibleLabel(title: string, count: number): string {
  return `${SUGGEST_UI.meToo}, ${playersAskedLabel(count)}, ${title}`;
}

/** The "Me too" button's visible words: pressed reads "You asked too". */
export function meTooLabel(voted: boolean): string {
  return voted ? SUGGEST_UI.youAskedToo : SUGGEST_UI.meToo;
}
