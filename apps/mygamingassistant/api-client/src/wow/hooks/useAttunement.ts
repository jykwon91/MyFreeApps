import { useEffect, useState } from "react";
import { loadAttunement } from "../lib/raidPrep/loadAttunement";
import type { PreBisQuestStep } from "../types/preBis/preBisQuestStep";
import type { RaidPrepAttunementStep } from "../types/raidPrep/raidPrepAttunementStep";

/**
 * Each attunement quest's details by quest id; null until they load (and if they can't: the list of
 * quest names still shows, and each links to its quest page). `steps` must be a stable reference.
 */
export function useAttunement(steps: readonly RaidPrepAttunementStep[]): ReadonlyMap<number, PreBisQuestStep> | null {
  const [loaded, setLoaded] = useState<{ steps: readonly RaidPrepAttunementStep[]; details: ReadonlyMap<number, PreBisQuestStep> } | null>(null);
  useEffect(() => {
    let live = true;
    loadAttunement(steps).then(
      (details) => live && setLoaded({ steps, details }),
      (error: unknown) => console.warn("Attunement quest details didn't load", error),
    );
    return () => {
      live = false;
    };
  }, [steps]);
  return loaded?.steps === steps ? loaded.details : null;
}
