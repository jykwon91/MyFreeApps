import { useCallback, useEffect, useMemo, useState } from "react";
import { LOAD_STATUS } from "../data/loadStatus";
import { loadCraftingData } from "../crafting/loadCraftingData";
import { isCraftingProfession } from "../lib/guideProfession";
import type { CraftingProfession } from "../types/crafting";
import type { CraftingData } from "../types/craftingData";
import type { LoadStatus } from "../types/loadStatus";

export interface CraftingDataSetState {
  status: LoadStatus;
  /** Every profession asked for that has loaded. */
  data: ReadonlyMap<CraftingProfession, CraftingData>;
  retry: () => void;
  /** A retry after a failure is under way; the failure stays until it ends. */
  retrying: boolean;
}

function statusOf(failed: boolean, loaded: number, wanted: number): LoadStatus {
  if (failed) return LOAD_STATUS.error;
  return loaded === wanted ? LOAD_STATUS.ready : LOAD_STATUS.loading;
}

/** Several crafting professions' data at once; each file is kept once it has loaded. */
export function useCraftingDataSet(professions: readonly CraftingProfession[]): CraftingDataSetState {
  const [loaded, setLoaded] = useState<ReadonlyMap<CraftingProfession, CraftingData>>(() => new Map());
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [retrying, setRetrying] = useState(false);
  // A stable key, so a new array with the same professions doesn't reload.
  const key = professions.join(",");
  const wanted = useMemo(() => key.split(",").filter(isCraftingProfession), [key]);

  useEffect(() => {
    let active = true;
    Promise.all(wanted.map(async (p) => [p, await loadCraftingData(p)] as const))
      .then((pairs) => {
        if (!active) return;
        setFailed(false);
        setRetrying(false);
        setLoaded((prev) => new Map([...prev, ...pairs]));
      })
      .catch(() => {
        if (!active) return;
        setFailed(true);
        setRetrying(false);
      });
    return () => {
      active = false;
    };
  }, [wanted, attempt]);

  const retry = useCallback(() => {
    setRetrying(true);
    setAttempt((n) => n + 1);
  }, []);
  const data = useMemo(
    () => new Map(wanted.flatMap((p) => {
      const d = loaded.get(p);
      return d ? [[p, d] as const] : [];
    })),
    [loaded, wanted],
  );
  return { status: statusOf(failed, data.size, wanted.length), data, retry, retrying };
}
