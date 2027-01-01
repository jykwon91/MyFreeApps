import { decodeClientItems } from "./decodeClientItems";
import { getWowPlatform } from "./platform/wowPlatform";
import type { ClientItemList } from "../types/clientItemList";
import { memoizeUntilFailure } from "@platform/core/utils/memoizeUntilFailure";

// ~600 KB (~100 KB gzipped), loaded the first time the item search is shown, then shared by every card.
async function fetchList(): Promise<ClientItemList> {
  const [items, suffix] = await Promise.all([
    getWowPlatform().dataFiles.items(),
    // Tiny, so a normal lazy chunk (an asset this small would be inlined as a data: URL).
    import("../data/items/classic/randomSuffixItems.json"),
  ]);
  return decodeClientItems(items, suffix.default.ids);
}

/** The item list, loaded once. A failed load is forgotten so the next call tries again. */
export const loadClientItems = memoizeUntilFailure<ClientItemList>(fetchList);

/** Start loading in the background; a failure shows when the search asks for the list. */
export function prefetchClientItems(): void {
  loadClientItems().catch(() => undefined);
}
