import { decodeClientItems } from "@/games/wow-forever/lib/decodeClientItems";
import { getWowPlatform } from "@/games/wow-forever/lib/platform/wowPlatform";
import type { ClientItemList } from "@/games/wow-forever/types/clientItemList";

// ~600 KB (~100 KB gzipped), loaded the first time the item search is shown, then shared by every card.
let pending: Promise<ClientItemList> | null = null;

async function fetchList(): Promise<ClientItemList> {
  const [items, suffix] = await Promise.all([
    getWowPlatform().dataFiles.items(),
    // Tiny, so a normal lazy chunk (an asset this small would be inlined as a data: URL).
    import("@/games/wow-forever/data/items/classic/randomSuffixItems.json"),
  ]);
  return decodeClientItems(items, suffix.default.ids);
}

/** The item list, loaded once. A failed load is forgotten so the next call tries again. */
export function loadClientItems(): Promise<ClientItemList> {
  if (!pending) {
    pending = fetchList().catch((error: unknown) => {
      pending = null;
      throw error;
    });
  }
  return pending;
}

/** Start loading in the background; a failure shows when the search asks for the list. */
export function prefetchClientItems(): void {
  loadClientItems().catch(() => undefined);
}
