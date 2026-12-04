import type { ChangeCategory } from "./changeCategory";
import type { ChangeFileEntry } from "./changeFileEntry";

/** One lazy shard of the feed: `data/changes/items.json`, `classic/talents.json` … */
export interface ChangeShardFile {
  category: ChangeCategory;
  build: string;
  entries: readonly ChangeFileEntry[];
}
