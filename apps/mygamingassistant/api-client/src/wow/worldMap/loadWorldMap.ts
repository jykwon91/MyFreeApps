import { decodeWorldMap } from "./decodeWorldMap";
import type { WorldMapData } from "../types/worldMap";
import { memoizeUntilFailure } from "@platform/core/utils/memoizeUntilFailure";

/**
 * Load the World Map data once per page session. The JSON is split into its
 * own chunks so the other WoW pages never download it.
 */
export const loadWorldMap = memoizeUntilFailure<WorldMapData>(() =>
  Promise.all([
    import("../data/worldMap/zones.json"),
    import("../data/worldMap/travel.json"),
    import("../data/worldMap/classic/classicServices.json"),
    import("../data/worldMap/classic/classicQuests.json"),
    import("../data/worldMap/classic/classicDungeons.json"),
    import("../data/worldMap/mapMasks.json"),
    import("../data/worldMap/areas.json"),
    import("../data/worldMap/classic/classicInteriors.json"),
  ]).then(([zones, travel, services, quests, dungeons, masks, areas, interiors]) =>
    decodeWorldMap({
      zones: zones.default,
      travel: travel.default,
      services: services.default,
      quests: quests.default,
      dungeons: dungeons.default,
      masks: masks.default,
      areas: areas.default,
      interiors: interiors.default,
    }),
  ),
);
