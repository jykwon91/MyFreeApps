import { decodeHunterPets } from "./decodeHunterPets";
import type { HunterPetsDataFiles } from "../../types/hunterPets/hunterPetsDataFiles";
import type { HunterPetsData } from "../../types/hunterPets/hunterPetsData";
import { memoizeUntilFailure } from "@platform/core/utils/memoizeUntilFailure";

/** The Hunter pets data, loaded once in its own chunks (a failed load is tried again next time). */
export const loadHunterPets = memoizeUntilFailure<HunterPetsData>(() =>
  Promise.all([
    import("../../data/hunterPets/hunterPets.json"),
    import("../../data/hunterPets/classic/tamableBeasts.json"),
  ]).then(([forever, classic]) =>
    decodeHunterPets({ forever: forever.default, classic: classic.default } as unknown as HunterPetsDataFiles),
  ),
);
