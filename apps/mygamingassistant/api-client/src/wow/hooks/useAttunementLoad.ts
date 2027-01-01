import { useCallback } from "react";
import { useRetryableLoad } from "./useRetryableLoad";
import { loadAttunement } from "../lib/raidPrep/loadAttunement";
import type { PreBisQuestStep } from "../types/preBis/preBisQuestStep";
import type { RaidPrepAttunementStep } from "../types/raidPrep/raidPrepAttunementStep";
import type { RetryableLoad } from "../types/shared/retryableLoad";
import type { PlayerFaction } from "../types/worldMap";

/**
 * Each attunement quest's details by quest id, with a way to try again when they don't load. Mount it only where the attunement is shown:
 * it reads the World Map and the quest files. `steps` must be a stable reference.
 */
export function useAttunementLoad(steps: readonly RaidPrepAttunementStep[], faction: PlayerFaction): RetryableLoad<ReadonlyMap<number, PreBisQuestStep>> {
  const load = useCallback(
    () =>
      loadAttunement(steps, faction).catch((error: unknown) => {
        console.warn("Attunement quest details didn't load", error);
        throw error;
      }),
    [steps, faction],
  );
  return useRetryableLoad(load);
}
