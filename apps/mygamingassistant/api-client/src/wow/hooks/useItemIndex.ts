import { useEffect, useState } from "react";
import { ITEM_INDEX_STATUS } from "../data/itemBrowser/itemBrowserConfig";
import { loadItemIndex } from "../lib/itemBrowser/loadItemIndex";
import type { ItemIndex } from "../types/itemBrowser/itemIndex";
import type { ItemIndexState } from "../types/itemBrowser/itemIndexState";
import { reloadApp } from "../lib/platform/reloadApp";

/** The item browser's index, loaded once (its own chunk). */
export function useItemIndex(): ItemIndexState {
  const [data, setData] = useState<ItemIndex | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    loadItemIndex().then(
      (loaded) => live && setData(loaded),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, []);

  if (data) return { status: ITEM_INDEX_STATUS.ready, data };
  if (failed) return { status: ITEM_INDEX_STATUS.error, retry: reloadApp };
  return { status: ITEM_INDEX_STATUS.loading };
}
