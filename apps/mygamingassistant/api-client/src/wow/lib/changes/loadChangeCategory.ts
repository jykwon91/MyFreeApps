import { CHANGE_SHARD_FILES } from "../../data/changes/changeFiles";
import { itemIcon } from "../icons/wowIcons";
import { loadChangeShards } from "./loadChangeShards";
import type { ChangeCategory } from "../../types/changes/changeCategory";
import type { ChangeEntry } from "../../types/changes/changeEntry";

/** Any category's rows, with item icons: what the Changes page shows. */
export function loadChangeCategory(category: ChangeCategory): Promise<readonly ChangeEntry[]> {
  return loadChangeShards(category, itemIcon, CHANGE_SHARD_FILES);
}
