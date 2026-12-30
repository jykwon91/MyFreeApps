import type { TrainerServiceRow } from "../../types/trainers/trainerServiceRow";
import type { TrainerServices } from "../../types/trainers/trainerServices";
import { memoizeUntilFailure } from "@platform/core/utils/memoizeUntilFailure";

/** The World Map's service NPCs and zones, in their own chunks, once per page session. */
export const loadTrainerServices = memoizeUntilFailure<TrainerServices>(() =>
  Promise.all([
    import("../../data/worldMap/classic/classicServices.json"),
    import("../../data/worldMap/zones.json"),
  ]).then(([services, zones]) => ({
    rows: services.default.rows as unknown as readonly TrainerServiceRow[],
    zones: zones.default.zones,
  })),
);
