import { decodeRaces } from "./decodeRaces";
import type { RacesDataFiles } from "../../types/races/racesDataFiles";
import type { RacesData } from "../../types/races/racesData";
import { memoizeUntilFailure } from "@platform/core/utils/memoizeUntilFailure";

/** The races page's data, loaded once in its own chunks (a failed load is tried again next time). */
export const loadRaces = memoizeUntilFailure<RacesData>(() =>
  Promise.all([
    import("../../data/races/races.json"),
    import("../../data/races/classic/racials.json"),
  ]).then(([forever, classic]) =>
    decodeRaces({ forever: forever.default, classic: classic.default } as unknown as RacesDataFiles),
  ),
);
