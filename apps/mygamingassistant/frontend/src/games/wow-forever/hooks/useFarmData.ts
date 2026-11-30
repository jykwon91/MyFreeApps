import { useEffect, useState } from "react";
import { LOAD_STATUS } from "@/games/wow-forever/data/loadStatus";
import { loadFarmData } from "@/games/wow-forever/lib/farm/loadFarmData";
import type { FarmData } from "@/games/wow-forever/types/farm/farmData";
import type { FarmDataState } from "@/games/wow-forever/types/farm/farmDataState";

// The browser remembers a module import that failed and won't fetch it again, so a retry reloads the page.
const reloadPage = () => window.location.reload();

/** The recipes and every material's sources, for the farm page. */
export function useFarmData(): FarmDataState {
  const [data, setData] = useState<FarmData | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    loadFarmData().then(
      (loaded) => live && setData(loaded),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, []);

  if (data) return { status: LOAD_STATUS.ready, data };
  if (failed) return { status: LOAD_STATUS.error, retry: reloadPage };
  return { status: LOAD_STATUS.loading };
}
