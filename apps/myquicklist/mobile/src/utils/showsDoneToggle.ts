import { LIST_EMPTY_KIND } from "@myquicklist/api-client/constants/listEmptyKind";
import type { QuickList } from "@myquicklist/api-client/types/quick-list/quick-list";
import { listEmptyKind } from "@myquicklist/api-client/utils/listEmptyKind";
import type { ListsListings } from "../types/ListsListings";

/** Whether a checklist shows "Show done" under its open notes: not while "All done" carries its own button. */
export function showsDoneToggle(list: QuickList, listings: ListsListings): boolean {
  const { open, done, isDoneShown } = listings;
  const nothingOpen = open.entries !== undefined && open.entries.length === 0;
  return !(nothingOpen && !isDoneShown && listEmptyKind(list, done.shownCount > 0) === LIST_EMPTY_KIND.ALL_DONE);
}
