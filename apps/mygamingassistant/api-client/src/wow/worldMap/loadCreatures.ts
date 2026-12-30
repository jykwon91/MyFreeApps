import { memoizeUntilFailure } from "@platform/core/utils/memoizeUntilFailure";
/**
 * `classicCreatures.json` — every other named creature and NPC, as imported. Its own lazy chunk, fetched once the
 * map is on screen, so the World Map's first load doesn't carry it.
 */
export const loadCreatures = memoizeUntilFailure<unknown>(() => import("../data/worldMap/classic/classicCreatures.json").then((file) => file.default));
