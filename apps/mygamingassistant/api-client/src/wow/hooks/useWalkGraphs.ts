import { useCallback, useEffect, useMemo, useState } from "react";
import { getWowPlatform } from "../lib/platform/wowPlatform";
import type { WalkGraphs } from "../worldMap/directions";
import { WalkFileVersionError } from "../worldMap/WalkFileVersionError";
import { decodeWalkGraph, type WalkGraph } from "../worldMap/walkGraph";

/** Continents with a generated walk graph (the website's `public/wow-walk/<mapId>.walk`). */
export const WALK_GRAPH_MAPS: ReadonlySet<number> = new Set([0, 1, 2991, 2997]);

export const WALK_STATUS = { idle: "idle", loading: "loading", ready: "ready", error: "error", outdated: "outdated" } as const;
export type WalkStatus = (typeof WALK_STATUS)[keyof typeof WALK_STATUS];

export interface WalkGraphsState {
  graphs: WalkGraphs;
  status: WalkStatus;
  retry: () => void;
}

// A continent's graph is a few MB: fetched once per page load, shared by every trip.
const loaded = new Map<number, Promise<WalkGraph>>();

async function fetchWalkGraph(mapId: number): Promise<WalkGraph> {
  const { walkGraph } = getWowPlatform().dataFiles;
  if (walkGraph === null) throw new Error("This app has no walk graphs");
  return decodeWalkGraph(await walkGraph(mapId));
}

/** Forgets the graphs loaded so far, so the next trip loads them again (for tests). */
export function resetLoadedWalkGraphs(): void {
  loaded.clear();
}

/** A walk file, fetched once per page load (a failed fetch is retried next time). */
export function loadWalkGraph(mapId: number): Promise<WalkGraph> {
  let pending = loaded.get(mapId);
  if (!pending) {
    pending = fetchWalkGraph(mapId);
    loaded.set(mapId, pending);
    // A failed fetch is forgotten, so Retry fetches again. A file of a layout this app can't read fails the same way every time:
    // it is remembered for the rest of the run, so opening Directions again doesn't download it again to fail again.
    pending.catch((error: unknown) => {
      if (!(error instanceof WalkFileVersionError)) loaded.delete(mapId);
    });
  }
  return pending;
}

/**
 * The walk graphs for these continents, loaded on demand (only while
 * directions are open). Continents without a graph are skipped — their
 * walks stay straight lines.
 */
export function useWalkGraphs(continents: readonly number[]): WalkGraphsState {
  const key = [...new Set(continents.filter((c) => WALK_GRAPH_MAPS.has(c)))].sort((a, b) => a - b).join(",");
  const [graphs, setGraphs] = useState<ReadonlyMap<number, WalkGraph>>(new Map());
  const [failed, setFailed] = useState<string | null>(null);
  const [isOutdated, setIsOutdated] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!key) return;
    let active = true;
    const ids = key.split(",").map(Number);
    Promise.all(ids.map(loadWalkGraph))
      .then((list) => {
        if (!active) return;
        setFailed(null);
        setGraphs((prev) => {
          const next = new Map(prev);
          list.forEach((g) => next.set(g.mapId, g));
          return next;
        });
      })
      .catch((error: unknown) => {
        if (!active) return;
        setIsOutdated(error instanceof WalkFileVersionError);
        setFailed(key);
      });
    return () => {
      active = false;
    };
  }, [key, attempt]);

  const retry = useCallback(() => {
    setFailed(null);
    setAttempt((n) => n + 1);
  }, []);

  const wanted = useMemo(() => (key ? key.split(",").map(Number) : []), [key]);
  const ready = wanted.every((id) => graphs.has(id));
  let status: WalkStatus = WALK_STATUS.idle;
  if (wanted.length) {
    if (ready) status = WALK_STATUS.ready;
    else if (failed !== key) status = WALK_STATUS.loading;
    else status = isOutdated ? WALK_STATUS.outdated : WALK_STATUS.error;
  }
  return { graphs, status, retry };
}
