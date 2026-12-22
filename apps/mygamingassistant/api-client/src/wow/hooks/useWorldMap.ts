import { useMemo } from "react";
import { useGetMapCapturesQuery } from "../api/wowMapCapturesApi";
import type { WorldMapData } from "../types/worldMap";
import { LOAD_STATUS } from "../data/loadStatus";
import { useWorldMapData } from "./useWorldMapData";
import type { LoadStatus } from "../types/loadStatus";
import { applyCaptures } from "../worldMap/capture/applyCaptures";

export interface WorldMapState {
  status: LoadStatus;
  /** Classic data with the in-game captures laid over it. */
  data: WorldMapData | null;
  retry: () => void;
  /** Captures didn't load — the map shows Classic locations only. */
  capturesFailed: boolean;
  /** The creature index's load (see `useWorldMapData`). */
  creaturesStatus: LoadStatus | null;
  retryCreatures: () => void;
}

/**
 * The World Map's data: the static Classic seed plus the captures from the
 * API. Waits for both so results don't jump around when captures arrive;
 * if captures fail, the Classic map still works. `creaturesWanted`: see `useWorldMapData`.
 */
export function useWorldMap(creaturesWanted = true): WorldMapState {
  const base = useWorldMapData(creaturesWanted);
  const captures = useGetMapCapturesQuery();
  const capturesPending = captures.isLoading;
  const capturesFailed = captures.isError;

  const data = useMemo(() => {
    if (!base.data || capturesPending) return null;
    return applyCaptures(base.data, captures.data?.captures ?? []);
  }, [base.data, capturesPending, captures.data]);

  const status = base.status === LOAD_STATUS.ready && capturesPending ? LOAD_STATUS.loading : base.status;
  return { status, data, retry: base.retry, capturesFailed, creaturesStatus: base.creaturesStatus, retryCreatures: base.retryCreatures };
}
