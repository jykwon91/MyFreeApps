import { loadItemIndex } from "../lib/itemBrowser/loadItemIndex";
import type { ItemIndex } from "../types/itemBrowser/itemIndex";
import type { RetryableLoad } from "../types/shared/retryableLoad";
import { useRetryableLoad } from "./useRetryableLoad";

/** The item browser's index, loaded once (its own chunk) and asked for again in place if that fails. */
export function useItemIndex(): RetryableLoad<ItemIndex> {
  return useRetryableLoad(loadItemIndex);
}
