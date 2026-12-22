import { LOAD_STATUS } from "../data/loadStatus";
import type { LoadStatus } from "../types/loadStatus";
import { useCallback, useEffect, useState } from "react";
import type { WorldMapData } from "../types/worldMap";
import { withCreatures } from "../worldMap/decodeWorldMap";
import { loadCreatures } from "../worldMap/loadCreatures";
import { loadWorldMap } from "../worldMap/loadWorldMap";

export interface WorldMapDataState {
  status: LoadStatus;
  data: WorldMapData | null;
  retry: () => void;
  /** The creature index's load, which only the search needs; null until it's wanted. */
  creaturesStatus: LoadStatus | null;
  /** Loads the creature index again after it failed. */
  retryCreatures: () => void;
}

/**
 * The World Map's static data. The creature index only adds to the search, so the map never waits for it or fails
 * without it; `creaturesWanted` false holds it back until the search is first used (the phone), true fetches it as soon
 * as the map is on screen (the website).
 */
export function useWorldMapData(creaturesWanted = true): WorldMapDataState {
  const [status, setStatus] = useState<LoadStatus>(LOAD_STATUS.loading);
  const [data, setData] = useState<WorldMapData | null>(null);
  const [attempt, setAttempt] = useState(0);
  // How the creature index's load ended; while it is wanted and not ended, it is loading.
  const [creaturesEnded, setCreaturesEnded] = useState<LoadStatus | null>(null);
  const [creaturesAttempt, setCreaturesAttempt] = useState(0);
  const loaded = data !== null;

  useEffect(() => {
    let active = true;
    loadWorldMap()
      .then((map) => {
        if (!active) return;
        setData(map);
        setStatus(LOAD_STATUS.ready);
      })
      .catch(() => {
        if (active) setStatus(LOAD_STATUS.error);
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  useEffect(() => {
    if (!loaded || !creaturesWanted) return;
    let active = true;
    loadCreatures()
      .then((raw) => {
        if (!active) return;
        setData((current) => (current && current.creatures.length === 0 ? withCreatures(current, raw) : current));
        setCreaturesEnded(LOAD_STATUS.ready);
      })
      .catch((error: unknown) => {
        console.warn("World Map: the creature index didn't load", error);
        if (active) setCreaturesEnded(LOAD_STATUS.error);
      });
    return () => {
      active = false;
    };
  }, [loaded, creaturesWanted, creaturesAttempt]);

  const retry = useCallback(() => {
    setStatus(LOAD_STATUS.loading);
    setAttempt((n) => n + 1);
  }, []);

  const retryCreatures = useCallback(() => {
    setCreaturesEnded(null);
    setCreaturesAttempt((n) => n + 1);
  }, []);

  const creaturesStatus = loaded && creaturesWanted ? (creaturesEnded ?? LOAD_STATUS.loading) : null;
  return { status, data, retry, creaturesStatus, retryCreatures };
}
