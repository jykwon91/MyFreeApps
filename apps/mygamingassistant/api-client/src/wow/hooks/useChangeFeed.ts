import { useCallback, useEffect, useState } from "react";
import type { ChangeCategory } from "../types/changes/changeCategory";
import type { ChangeEntry } from "../types/changes/changeEntry";
import type { ChangeFeedState } from "../types/changes/changeFeedState";

interface Loaded {
  category: ChangeCategory;
  attempt: number;
  entries: readonly ChangeEntry[] | null;
}

/**
 * One category's rows (its own lazy chunks, loaded once); loads again on retry after a failure.
 * The caller passes the loader (`loadChangeCategory` with icons, or `loadChangeRows` without): a default would pull the icon map into every app's start-up graph.
 */
export function useChangeFeed(category: ChangeCategory, load: (category: ChangeCategory) => Promise<readonly ChangeEntry[]>): ChangeFeedState {
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  useEffect(() => {
    let live = true;
    load(category).then(
      (entries) => live && setLoaded({ category, attempt, entries }),
      () => live && setLoaded({ category, attempt, entries: null }),
    );
    return () => {
      live = false;
    };
  }, [category, attempt, load]);

  // A category switch shows the skeleton, never the last category's rows.
  if (!loaded || loaded.category !== category) return { status: "loading" };
  if (loaded.entries) return { status: "ready", entries: loaded.entries };
  return { status: "error", retry, retrying: loaded.attempt !== attempt };
}
