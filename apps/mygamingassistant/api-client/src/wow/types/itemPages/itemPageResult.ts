import type { ITEM_PAGE_RESULT } from "./itemPageResultKind";
import type { ItemPage } from "./itemPage";
import type { OtherItem } from "./otherItem";

/** An item page's data: the item, a reward item outside the gear list, a Classic item no Forever client has shown yet, or no such item. */
export type ItemPageResult =
  | { kind: typeof ITEM_PAGE_RESULT.found; page: ItemPage }
  | { kind: typeof ITEM_PAGE_RESULT.other; item: OtherItem; clientBuild: string }
  | { kind: typeof ITEM_PAGE_RESULT.unseen; id: number; name: string }
  | { kind: typeof ITEM_PAGE_RESULT.unknown; id: number | null };
