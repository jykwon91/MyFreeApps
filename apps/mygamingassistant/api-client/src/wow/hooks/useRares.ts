import { useEffect, useState } from "react";
import { RARES_STATUS } from "../data/rares/raresConfig";
import { loadRares } from "../lib/rares/loadRares";
import type { RaresData } from "../types/rares/raresData";
import type { RaresState } from "../types/rares/raresState";
import { reloadApp } from "../lib/platform/reloadApp";

/** The rares data, loaded the first time `wanted` is true and kept after that. */
export function useRares(wanted: boolean = true): RaresState {
  const [started, setStarted] = useState(wanted);
  const [data, setData] = useState<RaresData | null>(null);
  const [failed, setFailed] = useState(false);

  if (wanted && !started) setStarted(true);

  useEffect(() => {
    if (!started) return;
    let live = true;
    loadRares().then(
      (loaded) => live && setData(loaded),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, [started]);

  if (data) return { status: RARES_STATUS.ready, data };
  if (failed) return { status: RARES_STATUS.error, retry: reloadApp };
  if (started) return { status: RARES_STATUS.loading };
  return { status: RARES_STATUS.idle };
}
