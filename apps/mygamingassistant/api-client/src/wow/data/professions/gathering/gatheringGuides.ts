import {
  HERBALISM_FOREVER_CHANGES,
  HERBALISM_NODES,
  HERBALISM_ROUTE,
  HERBALISM_STEPS,
} from "./herbalism";
import { HERBALISM_TRAINERS } from "./herbalismTrainers";
import { GATHERING_RANKS } from "./gatheringRanks";
import { MINING_TRAINERS } from "./gatheringTrainers";
import {
  MINING_FOREVER_CHANGES,
  MINING_NODES,
  MINING_ROUTE,
  MINING_STEPS,
} from "./mining";
import {
  SKINNING_FOREVER_CHANGES,
  SKINNING_ROUTE,
  SKINNING_STEPS,
} from "./skinning";
import { SKINNING_TRAINERS } from "./skinningTrainers";
import { GOLD_HERBS_SECTION_ID } from "./gatheringConfig";
import type { GatheringGuide } from "../../../types/gathering/gatheringGuide";
import { GATHERING_KIND } from "../../../types/gathering/gatheringKind";
import type { GatheringProfession } from "../../../types/gathering/gatheringProfession";
import type { NodeGatheringGuide } from "../../../types/gathering/nodeGatheringGuide";
import type { MiningFile } from "../../../types/gathering/miningFile";
import type { SkinningFile } from "../../../types/gathering/skinningFile";

/** Herbalism's guide, also read by the Making gold page's herb ranking. */
export const HERBALISM_GUIDE: NodeGatheringGuide = {
  kind: GATHERING_KIND.nodes,
  label: "Herbalism",
  verb: "pick",
  nodeLabel: "Herb",
  nodes: HERBALISM_NODES,
  ranks: GATHERING_RANKS,
  trainers: HERBALISM_TRAINERS,
  trainerNote: "Forever adds a Junior Herbalism Trainer in every starting area. They aren't on the World Map yet, and only teach up to 75.",
  steps: HERBALISM_STEPS,
  route: HERBALISM_ROUTE,
  routeIntro: "Pick each herb until it turns green, then move on to the next row's zones.",
  routeColumns: { name: "Herbs", materials: "Where", source: "Tip" },
  forever: HERBALISM_FOREVER_CHANGES,
  crafts: null,
  goldHref: `/wow-forever/gold#${GOLD_HERBS_SECTION_ID}`,
};

/** One guide per gathering profession; `kind` says whether it gathers from nodes or mobs. */
export const GATHERING_GUIDES: Readonly<Record<GatheringProfession, GatheringGuide>> = {
  mining: {
    kind: GATHERING_KIND.nodes,
    label: "Mining",
    verb: "mine",
    nodeLabel: "Ore",
    nodes: MINING_NODES,
    ranks: GATHERING_RANKS,
    trainers: MINING_TRAINERS,
    trainerNote: "Forever adds a Junior Mining Trainer in every starting area. They aren't on the World Map yet, and only teach up to 75.",
    steps: MINING_STEPS,
    route: MINING_ROUTE,
    routeIntro: "Mine each vein until it turns green, then move on to the next row's zones.",
    routeColumns: { name: "Ore", materials: "Where", source: "Tip" },
    forever: MINING_FOREVER_CHANGES,
    crafts: {
      title: "Smelting",
      intro: "Smelting turns ore into bars and gives Mining skill too. Each one is cast standing next to the object it names.",
      load: () => import("../crafting/mining.json").then((m) => m.default as MiningFile),
    },
  },
  herbalism: HERBALISM_GUIDE,
  skinning: {
    kind: GATHERING_KIND.mobs,
    label: "Skinning",
    verb: "skin",
    ranks: GATHERING_RANKS,
    trainers: SKINNING_TRAINERS,
    trainerNote: "Forever adds a Junior Skinning Trainer in every starting area. They aren't on the World Map yet, and only teach up to 75.",
    steps: SKINNING_STEPS,
    route: SKINNING_ROUTE,
    routeIntro: "Skin every beast you kill, and move on to the next row's zones as your skill grows. What each level skins into is under Reference.",
    routeColumns: { name: "Beasts", materials: "Where", source: "Tip" },
    forever: SKINNING_FOREVER_CHANGES,
    load: () =>
      import("../crafting/classic/skinning.json").then((m) => m.default as unknown as SkinningFile),
  },
};
