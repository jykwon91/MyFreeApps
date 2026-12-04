import type { WorldMapData } from "../types/worldMap";
import { decodeWorldMap } from "./decodeWorldMap";

let cached: Promise<WorldMapData> | null = null;

/**
 * Load the World Map data once per page session. The JSON is split into its
 * own chunks so the other WoW pages never download it.
 */
export function loadWorldMap(): Promise<WorldMapData> {
  if (!cached) {
    cached = Promise.all([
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
    );
    // A failed load (offline, bad deploy) must be retryable.
    cached.catch(() => {
      cached = null;
    });
  }
  return cached;
}
