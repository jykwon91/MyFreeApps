import type { ListEmptyKind } from "../types/quick-list/list-empty-kind";

export const LIST_EMPTY_KIND = {
  ALL_SORTED: "all_sorted",
  ALL_DONE: "all_done",
  NOTHING_YET: "nothing_yet",
} as const satisfies Record<string, ListEmptyKind>;
