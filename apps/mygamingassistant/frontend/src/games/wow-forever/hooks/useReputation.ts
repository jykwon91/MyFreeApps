import { useEffect, useState } from "react";
import { REPUTATION_STATUS } from "@/games/wow-forever/data/reputation/reputationConfig";
import type { StatValues } from "@/games/wow-forever/data/statKeys";
import { loadGearData } from "@/games/wow-forever/gear/gearDataLoader";
import { loadClientItems } from "@/games/wow-forever/lib/clientItemsLoader";
import { loadReputation } from "@/games/wow-forever/lib/reputation/loadReputation";
import type { ClientItemList } from "@/games/wow-forever/types/clientItemList";
import type { ReputationData } from "@/games/wow-forever/types/reputation/reputationData";
import type { ReputationState } from "@/games/wow-forever/types/reputation/reputationState";

// The browser remembers a module import that failed and won't fetch it again, so a retry reloads the page.
const reloadPage = () => window.location.reload();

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
  if (failed) return { status: REPUTATION_STATUS.error, retry: reloadPage };
  return { status: REPUTATION_STATUS.loading };
}
