import indexJson from "@/games/wow-forever/data/changes/index.json";
import { jsonFile } from "@/games/wow-forever/lib/jsonFile";
import type { ChangeIndex } from "@/games/wow-forever/types/changes/changeIndex";
import type { ChangeShardFile } from "@/games/wow-forever/types/changes/changeShardFile";

/** The feed's index (small, in the page's chunk): builds, counts, gaps and each category's shards. */
export const CHANGE_INDEX: ChangeIndex = indexJson;

/**
 * Each shard is its own lazy chunk, loaded only when its category is shown.
 * Keys are `./items.json`, `./classic/talents.json` …; `CHANGE_INDEX.shards` names them.
 * `wowJsonFileMaps.test.ts` checks the list matches the files on disk.
 */
export const CHANGE_SHARD_FILES: Readonly<Record<string, () => Promise<ChangeShardFile>>> = {
  "./items.json": jsonFile(() => import("./items.json")),
  "./itemsNew.json": jsonFile(() => import("./itemsNew.json")),
  "./quests.json": jsonFile(() => import("./quests.json")),
  "./zones.json": jsonFile(() => import("./zones.json")),
  "./classic/spells.json": jsonFile(() => import("./classic/spells.json")),
  "./classic/talents.json": jsonFile(() => import("./classic/talents.json")),
};
