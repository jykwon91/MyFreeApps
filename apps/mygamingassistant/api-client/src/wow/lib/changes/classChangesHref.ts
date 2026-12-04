import { CHANGES_PATH, CHANGE_CATEGORY_PARAM, CHANGE_CLASS_PARAM } from "../../data/changes/changeFeedConfig";
import type { WowClassId } from "../../data/classes";
import type { ClassChangeCategory } from "../../types/changes/classChangeCategory";

/** The Changes page filtered to a class: `/wow-forever/changes?cat=spells&class=mage`. Without a category, its default. */
export function classChangesHref(classId: WowClassId, category?: ClassChangeCategory): string {
  const params = new URLSearchParams();
  if (category) params.set(CHANGE_CATEGORY_PARAM, category);
  params.set(CHANGE_CLASS_PARAM, classId);
  return `${CHANGES_PATH}?${params.toString()}`;
}
