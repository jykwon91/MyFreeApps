import { useState } from "react";
import { RARES_STATUS } from "../data/rares/raresConfig";
import { loadRares } from "../lib/rares/loadRares";
import type { RaresState } from "../types/rares/raresState";
import { useRetryableLoad } from "./useRetryableLoad";

/** The rares data, loaded the first time `wanted` is true and kept after that; asked for again in place if it fails. */
export function useRares(wanted: boolean = true): RaresState {
  const [started, setStarted] = useState(wanted);
  if (wanted && !started) setStarted(true);
  const state = useRetryableLoad(started ? loadRares : null);
  return started ? state : { status: RARES_STATUS.idle };
}
