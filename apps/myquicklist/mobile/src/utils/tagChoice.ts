import type { ConsumeTag } from "@myquicklist/api-client/types/entry/consume-tag";
import { NO_TAG_VALUE } from "../constants/tagSheet";
import type { TagChoice } from "../types/TagChoice";

/** The sheet's choice for a note's tag. */
export function tagChoiceOf(tag: ConsumeTag | null): TagChoice {
  return tag === null ? NO_TAG_VALUE : tag;
}

/** The note's tag for a sheet choice. */
export function tagOfChoice(choice: TagChoice): ConsumeTag | null {
  return choice === NO_TAG_VALUE ? null : choice;
}
