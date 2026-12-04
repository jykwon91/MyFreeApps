import type { TrainerNpcSpells } from "../../types/trainers/trainerNpcSpells";

let cached: Promise<TrainerNpcSpells> | null = null;

/** Per-trainer recipe lists (cmangos Classic data), loaded once per session. */
export function loadTrainerNpcSpells(): Promise<TrainerNpcSpells> {
  if (!cached) {
    cached = import(
      "../../data/professions/crafting/classic/trainerNpcSpells.json"
    ).then((m) => m.default as unknown as TrainerNpcSpells);
    // A failed load must be retryable on the next call.
    cached.catch(() => {
      cached = null;
    });
  }
  return cached;
}
