import type { QuickList } from "../types/quick-list/quick-list";

function hasOpenNotes(list: QuickList): boolean {
  return list.open_count > 0;
}

/**
 * The lists in tab order: by sort_order, with Unsorted first while it holds
 * notes to deal with and last once it's empty. The first tab is the default.
 */
export function orderListTabs(lists: readonly QuickList[]): QuickList[] {
  const ordered = [...lists].sort((a, b) => a.sort_order - b.sort_order);
  const unsorted = ordered.filter((list) => list.is_system);
  const rest = ordered.filter((list) => !list.is_system);
  if (unsorted.some(hasOpenNotes)) return [...unsorted, ...rest];
  return [...rest, ...unsorted];
}

/** The list a tab id in the URL names, or the default (first) tab when it names none of them. `tabs` are in tab order. */
export function selectedListId(tabs: readonly QuickList[], requested: string | null): string | null {
  if (requested !== null && tabs.some((list) => list.id === requested)) return requested;
  return tabs[0]?.id ?? null;
}
