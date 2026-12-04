import type { MobGatheringGuide } from "./mobGatheringGuide";
import type { NodeGatheringGuide } from "./nodeGatheringGuide";

/** Everything one gathering guide shows. Fill one per `GatheringProfession`; `kind` picks how "right now" works. */
export type GatheringGuide = NodeGatheringGuide | MobGatheringGuide;
