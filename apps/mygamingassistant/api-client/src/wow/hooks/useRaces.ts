import { useEffect, useState } from "react";
import { RACES_STATUS } from "../data/races/racesConfig";
import { loadRaces } from "../lib/races/loadRaces";
import type { RacesData } from "../types/races/racesData";
import type { RacesState } from "../types/races/racesState";
import { reloadApp } from "../lib/platform/reloadApp";

/** The races page's data, loaded on mount. */
export function useRaces(): RacesState {
  const [data, setData] = useState<RacesData | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    loadRaces().then(
      (loaded) => live && setData(loaded),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, []);

  if (data) return { status: RACES_STATUS.ready, data };
  if (failed) return { status: RACES_STATUS.error, retry: reloadApp };
  return { status: RACES_STATUS.loading };
}
