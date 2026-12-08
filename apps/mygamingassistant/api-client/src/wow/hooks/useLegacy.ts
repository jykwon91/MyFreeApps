import { loadLegacy } from "../lib/legacy/loadLegacy";
import type { LegacyData } from "../types/legacy/legacyData";
import type { RetryableLoad } from "../types/shared/retryableLoad";
import { useRetryableLoad } from "./useRetryableLoad";

/** The Legacy planner's data, loaded on mount; Try again loads it again in place. */
export function useLegacy(): RetryableLoad<LegacyData> {
  return useRetryableLoad(loadLegacy);
}
