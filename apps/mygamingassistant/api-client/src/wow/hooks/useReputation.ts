import { useMemo } from "react";
import { REPUTATION_STATUS } from "../data/reputation/reputationConfig";
import type { ReputationState } from "../types/reputation/reputationState";
import { loadReputationData } from "../lib/reputation/loadReputationData";
import { useRetryableLoad } from "./useRetryableLoad";

/** The reputation rewards, the item list and the Equip-spell stats (for "good for your class"), loaded together; Retry loads them again in place. */
export function useReputation(): ReputationState {
  const loaded = useRetryableLoad(loadReputationData);
  return useMemo<ReputationState>(() => {
    if (loaded.status === "ready") return { status: REPUTATION_STATUS.ready, ...loaded.data };
    if (loaded.status === "error") return { status: REPUTATION_STATUS.error, retry: loaded.retry, retrying: loaded.retrying };
    return { status: REPUTATION_STATUS.loading };
  }, [loaded]);
}
