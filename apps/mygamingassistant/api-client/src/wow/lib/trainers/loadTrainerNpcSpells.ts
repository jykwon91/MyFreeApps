import type { TrainerNpcSpells } from "../../types/trainers/trainerNpcSpells";
import { memoizeUntilFailure } from "@platform/core/utils/memoizeUntilFailure";

/** Per-trainer recipe lists (cmangos Classic data), loaded once per session. */
export const loadTrainerNpcSpells = memoizeUntilFailure<TrainerNpcSpells>(() =>
  import(
    "../../data/professions/crafting/classic/trainerNpcSpells.json"
  ).then((m) => m.default as unknown as TrainerNpcSpells),
);
