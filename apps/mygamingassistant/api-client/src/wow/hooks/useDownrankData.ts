import { loadDownrank } from "../lib/downrank/loadDownrank";
import type { DownrankLoadState } from "../types/downrank/downrankLoadState";
import { useRetryableLoad } from "./useRetryableLoad";

/** The calculator's spell families (a lazy chunk, loaded once); loads again on retry after a failure. */
export function useDownrankData(): DownrankLoadState {
  const state = useRetryableLoad(loadDownrank);
  return state.status === "ready" ? { status: "ready", families: state.data } : state;
}
