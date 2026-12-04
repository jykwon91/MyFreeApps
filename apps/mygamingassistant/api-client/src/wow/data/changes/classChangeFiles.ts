import { jsonFile } from "../../lib/jsonFile";
import type { ChangeShardFile } from "../../types/changes/changeShardFile";

/**
 * The shards class talent and spell changes are in, apart from `changeFiles.ts`: the phone app ships every file a
 * loader map names, and its class screen reads only these.
 */
export const CLASS_CHANGE_SHARD_FILES: Readonly<Record<string, () => Promise<ChangeShardFile>>> = {
  "./classic/spells.json": jsonFile(() => import("./classic/spells.json")),
  "./classic/talents.json": jsonFile(() => import("./classic/talents.json")),
};
