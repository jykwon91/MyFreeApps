import { useEffect, useState } from "react";
import type { PlayerFaction } from "../types/worldMap";
import { loadAttunement } from "../lib/raidPrep/loadAttunement";
import type { PreBisQuestStep } from "../types/preBis/preBisQuestStep";
import type { RaidPrepAttunementStep } from "../types/raidPrep/raidPrepAttunementStep";

/**
 * Each attunement quest's details by quest id; null until they load (and if they can't: the list of
 * quest names still shows, and each links to its quest page). `steps` must be a stable reference.
 */
export function useAttunement(steps: readonly RaidPrepAttunementStep[], faction: PlayerFaction): ReadonlyMap<number, PreBisQuestStep> | null {
  const [loaded, setLoaded] = useState<{ steps: readonly RaidPrepAttunementStep[]; faction: PlayerFaction; details: ReadonlyMap<number, PreBisQuestStep> } | null>(null);
  useEffect(() => {
    let live = true;
    loadAttunement(steps, faction).then(
      (details) => live && setLoaded({ steps, faction, details }),
      (error: unknown) => console.warn("Attunement quest details didn't load", error),
    );
    return () => {
      live = false;
    };
  }, [steps, faction]);
  return loaded?.steps === steps && loaded.faction === faction ? loaded.details : null;
}
