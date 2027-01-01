import type { WorldZone } from "../types/worldMap";
import { decodeQuestGivers } from "./decodeWorldMap";
import { decodeZone } from "./decodeZone";
import type { PreBisWorld } from "../types/preBis/preBisWorld";
import { memoizeUntilFailure } from "@platform/core/utils/memoizeUntilFailure";

/**
 * The slice of the World Map the pre-raid plan reads: zones (continent and name) and quest-giver spots.
 * Loading it whole would also pull the masks, areas, services, travel and interiors files, none of which the plan uses.
 */
export const loadPreBisWorld = memoizeUntilFailure<PreBisWorld>(() =>
  Promise.all([import("../data/worldMap/zones.json"), import("../data/worldMap/classic/classicQuests.json")]).then(([zones, quests]) => {
    const list: WorldZone[] = (zones.default as { zones: unknown[] }).zones.map(decodeZone);
    return { zoneById: new Map(list.map((z) => [z.id, z])), questGivers: decodeQuestGivers(quests.default) };
  }),
);
