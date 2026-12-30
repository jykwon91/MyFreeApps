import { CATEGORY_STATUS } from "@myquicklist/api-client/constants/categoryStatus";
import type { Entry } from "@myquicklist/api-client/types/entry/entry";
import type { QuickList } from "@myquicklist/api-client/types/quick-list/quick-list";

/**
 * The lists to offer as one-tap buttons under a note: only for one the categorizer couldn't place (failed, or left on
 * Unsorted), never while it is still sorting. Every list but Unsorted and the note's own, in the screen's sort order.
 */
export function quickPickLists(entry: Entry, lists: readonly QuickList[], listsById: ReadonlyMap<string, QuickList>): QuickList[] {
  if (entry.category_status === CATEGORY_STATUS.PENDING) return [];
  const isUnsorted = entry.category_status === CATEGORY_STATUS.FAILED || (listsById.get(entry.list_id)?.is_system ?? false);
  if (!isUnsorted) return [];
  return lists.filter((list) => !list.is_system && list.id !== entry.list_id);
}
