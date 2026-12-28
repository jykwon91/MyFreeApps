import { CATEGORY_STATUS } from "../constants/categoryStatus";
import { SORT_ANNOUNCE_COPY } from "../constants/copy";
import type { CategoryStatus } from "../types/entry/category-status";
import type { Entry } from "../types/entry/entry";
import type { SortChange } from "../types/entry/sort-change";
import type { QuickList } from "../types/quick-list/quick-list";

/**
 * The notes that were pending in `previous` (status by client_id) and the
 * categorizer has now finished with. Keyed by client_id because a just-saved
 * note shows under it before the server's id arrives. A note the owner moved
 * themselves (corrected) isn't one: they know where it went.
 */
export function sortChanges(
  previous: Readonly<Record<string, CategoryStatus>>,
  entries: readonly Entry[],
  listsById: ReadonlyMap<string, QuickList>,
): SortChange[] {
  const changes: SortChange[] = [];
  for (const entry of entries) {
    if (previous[entry.client_id] !== CATEGORY_STATUS.PENDING) continue;
    if (entry.category_status === CATEGORY_STATUS.SORTED) {
      const list = listsById.get(entry.list_id);
      changes.push({ clientId: entry.client_id, filedIn: list && !list.is_system ? list.name : null });
    } else if (entry.category_status === CATEGORY_STATUS.FAILED) {
      changes.push({ clientId: entry.client_id, filedIn: null });
    }
  }
  return changes;
}

export function sortAnnouncement(change: SortChange): string {
  if (change.filedIn === null) return SORT_ANNOUNCE_COPY.leftUnsorted;
  return SORT_ANNOUNCE_COPY.filedIn(change.filedIn);
}
