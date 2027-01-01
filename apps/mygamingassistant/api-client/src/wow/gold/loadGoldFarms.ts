import { decodeGoldFarms, type GoldFarm } from "./goldFarms";
import type { GoldFarmsFile } from "./goldFarmsFile";
import { memoizeUntilFailure } from "@platform/core/utils/memoizeUntilFailure";

/** Every farm, loaded in its own chunk the first time Ask needs it (a failed load is tried again next time). */
export const loadGoldFarms = memoizeUntilFailure<readonly GoldFarm[]>(() =>
  import("../data/gold/classic/goldFarms.json").then((file) =>
    decodeGoldFarms(file.default as unknown as GoldFarmsFile),
  ),
);
