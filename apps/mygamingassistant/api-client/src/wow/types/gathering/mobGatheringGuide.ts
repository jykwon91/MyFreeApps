import type { GatheringGuideBase } from "./gatheringGuideBase";
import type { GATHERING_KIND } from "./gatheringKind";
import type { SkinningFile } from "./skinningFile";

/** A guide that gathers from mobs (Skinning): the mob levels your skill and level reach, and where those mobs are. */
export interface MobGatheringGuide extends GatheringGuideBase {
  kind: typeof GATHERING_KIND.mobs;
  /** The generated mob file — loaded only when the guide opens. */
  load: () => Promise<SkinningFile>;
}
