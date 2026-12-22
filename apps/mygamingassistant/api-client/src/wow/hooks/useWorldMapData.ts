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
        if (active) setData((current) => (current && current.creatures.length === 0 ? withCreatures(current, raw) : current));
      })
      .catch((error: unknown) => console.warn("World Map: the creature index didn't load", error));
    return () => {
      active = false;
    };
  }, [loaded, creaturesWanted]);

  const retry = useCallback(() => {
    setStatus(LOAD_STATUS.loading);
    setAttempt((n) => n + 1);
  }, []);

  return { status, data, retry };
}
