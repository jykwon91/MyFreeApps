import type { QuickList } from "../types/quick-list/quick-list";

export function listsById(lists: readonly QuickList[]): ReadonlyMap<string, QuickList> {
  return new Map(lists.map((list) => [list.id, list]));
}
