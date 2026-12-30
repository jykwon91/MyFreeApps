import { decodeItemIndex } from "./decodeItemIndex";
import type { ItemIndexFile } from "../../types/itemBrowser/itemIndexFile";
import type { ItemIndex } from "../../types/itemBrowser/itemIndex";
import { memoizeUntilFailure } from "@platform/core/utils/memoizeUntilFailure";

/** The item browser's index, loaded once in its own chunk (a failed load is tried again next time). */
export const loadItemIndex = memoizeUntilFailure<ItemIndex>(() =>
  import("../../data/items/itemIndex.json").then((file) =>
    decodeItemIndex(file.default as unknown as ItemIndexFile),
  ),
);
