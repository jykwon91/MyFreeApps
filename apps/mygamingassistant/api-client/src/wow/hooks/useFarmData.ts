import { LOAD_STATUS } from "../data/loadStatus";
import { loadFarmData } from "../lib/farm/loadFarmData";
import type { FarmDataState } from "../types/farm/farmDataState";
import { useRetryableLoad } from "./useRetryableLoad";

/** The recipes and every material's sources, for the farm page. A failed load is retried in place. */
export function useFarmData(): FarmDataState {
  const state = useRetryableLoad(loadFarmData);
  if (state.status === "ready") return { status: LOAD_STATUS.ready, data: state.data };
  if (state.status === "error") return { status: LOAD_STATUS.error, retry: state.retry, retrying: state.retrying };
  return { status: LOAD_STATUS.loading };
}
