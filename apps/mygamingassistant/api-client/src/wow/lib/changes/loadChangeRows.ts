import { CHANGE_SHARD_FILES } from "../../data/changes/changeFiles";
import { loadChangeShards } from "./loadChangeShards";
import type { ChangeCategory } from "../../types/changes/changeCategory";
import type { ChangeEntry } from "../../types/changes/changeEntry";

/** Any category's rows with no item icon looked up (`iconItemId` says which): the phone draws icons from its own icon file. */
export function loadChangeRows(category: ChangeCategory): Promise<readonly ChangeEntry[]> {
  return loadChangeShards(category, () => null, CHANGE_SHARD_FILES);
}
