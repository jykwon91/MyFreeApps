import { CLASS_TAGGED_CATEGORIES } from "@mygamingassistant/api-client/wow/data/changes/changeCategories";
import { CHANGE_CLASS_LABELS } from "@mygamingassistant/api-client/wow/data/changes/changeClassOptions";
import type { ChangeCategory } from "@mygamingassistant/api-client/wow/types/changes/changeCategory";
import type { ChangeFilters } from "@mygamingassistant/api-client/wow/types/changes/changeFilters";
import { CHANGE_FILTER_KIND, CHANGE_MESSAGES } from "../constants/wowChanges";
import type { ChangeFilterChip } from "../types/ChangeFilterChip";

/** Whether the category's rows carry classes: where the class filter applies, shows as a chip and gets a row in the sheet. */
export function hasClassFilter(category: ChangeCategory): boolean {
  return CLASS_TAGGED_CATEGORIES.has(category);
}

/**
 * The filters that are on, one chip each. A class left over from another category isn't one: it doesn't apply here. The chip
 * row, the Filters button's count and the sheet's class row all follow this.
 */
export function changeFilterChips({ category, classId, sinceLastBuild }: ChangeFilters): ChangeFilterChip[] {
  const chips: ChangeFilterChip[] = [];
  if (classId && hasClassFilter(category)) chips.push({ kind: CHANGE_FILTER_KIND.classId, value: classId, label: CHANGE_CLASS_LABELS[classId] });
  if (sinceLastBuild) chips.push({ kind: CHANGE_FILTER_KIND.since, value: CHANGE_FILTER_KIND.since, label: CHANGE_MESSAGES.sinceChip });
  return chips;
}

/** What turns a chip's filter off. */
export function withoutChangeFilter(chip: ChangeFilterChip): Partial<ChangeFilters> {
  return chip.kind === CHANGE_FILTER_KIND.classId ? { classId: null } : { sinceLastBuild: false };
}
