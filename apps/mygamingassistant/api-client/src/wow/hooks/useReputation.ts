import { useEffect, useState } from "react";
import { REPUTATION_STATUS } from "../data/reputation/reputationConfig";
import type { StatValues } from "../data/statKeys";
import { loadGearData } from "../gear/gearDataLoader";
import { loadClientItems } from "../lib/clientItemsLoader";
import { loadReputation } from "../lib/reputation/loadReputation";
import type { ClientItemList } from "../types/clientItemList";
import type { ReputationData } from "../types/reputation/reputationData";
import type { ReputationState } from "../types/reputation/reputationState";
import { reloadApp } from "../lib/platform/reloadApp";

/** The reputation rewards, the item list and the Equip-spell stats (for "good for your class"), loaded together. */
export function useReputation(): ReputationState {
  const [loaded, setLoaded] = useState<{
    data: ReputationData;
    items: ClientItemList;
    equipStats: ReadonlyMap<number, StatValues>;
  } | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    Promise.all([loadReputation(), loadClientItems(), loadGearData()]).then(
      ([data, items, gear]) => live && setLoaded({ data, items, equipStats: gear.equipStats }),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, []);

  if (loaded) return { status: REPUTATION_STATUS.ready, ...loaded };
  if (failed) return { status: REPUTATION_STATUS.error, retry: reloadApp };
  return { status: REPUTATION_STATUS.loading };
}
