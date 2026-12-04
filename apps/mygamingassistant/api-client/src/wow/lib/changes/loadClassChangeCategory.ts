import { CLASS_CHANGE_SHARD_FILES } from "../../data/changes/classChangeFiles";
import { loadChangeShards } from "./loadChangeShards";
import type { ChangeEntry } from "../../types/changes/changeEntry";
import type { ClassChangeCategory } from "../../types/changes/classChangeCategory";

/** These categories have no item rows (`wowClassChanges.test.ts`); one appearing must not pass as a missing icon. */
function noItemIcons(itemId: number): never {
  throw new Error(`a class change names item ${itemId}'s icon: load it through loadChangeCategory's item icons`);
}

/** Talent or class spell changes, without the item icon map. */
export function loadClassChangeCategory(category: ClassChangeCategory): Promise<readonly ChangeEntry[]> {
  return loadChangeShards(category, noItemIcons, CLASS_CHANGE_SHARD_FILES);
}
