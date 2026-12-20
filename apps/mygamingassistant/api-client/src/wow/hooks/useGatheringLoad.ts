import { useMemo } from "react";
import type { GatheringLoadState } from "../types/gathering/gatheringLoadState";
import { useRetryableLoad } from "./useRetryableLoad";

/**
 * A gathering guide's generated data — loaded only when the guide opens, and asked for again in place if it fails.
 * `load` must be a module-level function: the data reloads when `guide` or `load` changes.
 */
export function useGatheringLoad<G, T>(guide: G, load: (guide: G) => Promise<T>): GatheringLoadState<T> {
  const loader = useMemo(() => () => load(guide), [guide, load]);
  return useRetryableLoad(loader);
}
