import { CHANGE_INDEX, CHANGE_SHARD_FILES } from "../../data/changes/changeFiles";
import { decodeChangeEntry } from "./decodeChangeEntry";
import type { ChangeCategory } from "../../types/changes/changeCategory";
import type { ChangeEntry } from "../../types/changes/changeEntry";
import type { ItemIconLookup } from "../../types/icons/itemIconLookup";

const cache = new Map<ChangeCategory, Promise<readonly ChangeEntry[]>>();

/**
 * One category's rows (its shards, decoded), loaded once per visit; a failed load is forgotten so a retry fetches again.
 * Cached by category alone, so every `itemIcon` passed for a category must decode its rows the same way.
 */
export function loadChangeShards(category: ChangeCategory, itemIcon: ItemIconLookup): Promise<readonly ChangeEntry[]> {
  const cached = cache.get(category);
  if (cached) return cached;
  const loaders = CHANGE_INDEX.shards[category].map((path) => CHANGE_SHARD_FILES[`./${path}`]);
  if (loaders.some((load) => !load)) return Promise.reject(new Error(`no change data for ${category}`));
  const loading = Promise.all(loaders.map((load) => load())).then((files) =>
    files.flatMap((file) => file.entries.map((entry) => decodeChangeEntry(category, entry, itemIcon))),
  );
  cache.set(category, loading);
  loading.catch(() => cache.delete(category));
  return loading;
}
