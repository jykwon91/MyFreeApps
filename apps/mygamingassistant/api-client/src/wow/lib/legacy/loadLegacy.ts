import { decodeLegacy } from "./decodeLegacy";
import type { LegacyDataFile } from "../../types/legacy/legacyDataFile";
import type { LegacyData } from "../../types/legacy/legacyData";
import { memoizeUntilFailure } from "@platform/core/utils/memoizeUntilFailure";

/** The Legacy planner's data, loaded once in its own chunk (a failed load is tried again next time). */
export const loadLegacy = memoizeUntilFailure<LegacyData>(() =>
  import("../../data/legacy/legacy.json").then((file) =>
    decodeLegacy(file.default as unknown as LegacyDataFile),
  ),
);
