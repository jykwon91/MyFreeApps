import { useEffect, useRef } from "react";
import type { CategoryStatus } from "../types/entry/category-status";
import type { Entry } from "../types/entry/entry";
import type { QuickList } from "../types/quick-list/quick-list";
import { sortAnnouncement, sortChanges } from "../utils/sortChanges";

/**
 * Says "Filed in X." or "Left in Unsorted." when a note on screen is sorted
 * while the owner watches, through `announce` (the web page's live region, the
 * phone's screen-reader announcement).
 */
export function useSortAnnouncements(
  entries: readonly Entry[],
  listsById: ReadonlyMap<string, QuickList>,
  announce: (text: string) => void,
): void {
  const previous = useRef<Record<string, CategoryStatus>>({});
  useEffect(() => {
    const changes = sortChanges(previous.current, entries, listsById);
    if (changes.length > 0) announce(changes.map(sortAnnouncement).join(" "));
    previous.current = Object.fromEntries(entries.map((entry) => [entry.client_id, entry.category_status]));
  }, [entries, listsById, announce]);
}
