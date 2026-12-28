import type { QuickList } from "@myquicklist/api-client/types/quick-list/quick-list";
import { LIST_EMPTY_KIND } from "@/constants/listEmptyKind";
import type { ListEmptyKind } from "@/types/list-empty-kind";

/** Which empty state a list with no open notes shows; `hasDone` is whether it has done ones. */
export function listEmptyKind(list: QuickList, hasDone: boolean): ListEmptyKind {
  if (list.is_system) return LIST_EMPTY_KIND.ALL_SORTED;
  if (hasDone) return LIST_EMPTY_KIND.ALL_DONE;
  return LIST_EMPTY_KIND.NOTHING_YET;
}
