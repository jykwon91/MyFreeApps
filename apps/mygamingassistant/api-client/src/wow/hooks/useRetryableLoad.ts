import { useCallback, useEffect, useState } from "react";
import type { RetryableLoad } from "../types/shared/retryableLoad";

interface Loaded<T> {
  load: () => Promise<T>;
  attempt: number;
  result: { data: T } | null;
}

/**
 * Runs `load` on mount, again on `retry`, and again when `load` itself changes: pass a stable function.
 * The loader must forget a failed load, or a retry gets the same failure back. `null` waits: nothing loads yet.
 */
export function useRetryableLoad<T>(load: (() => Promise<T>) | null): RetryableLoad<T> {
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<Loaded<T> | null>(null);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  useEffect(() => {
    if (!load) return;
    let live = true;
    load().then(
      (data) => live && setLoaded({ load, attempt, result: { data } }),
      () => live && setLoaded({ load, attempt, result: null }),
    );
    return () => {
      live = false;
    };
  }, [load, attempt]);

  if (!load || !loaded || loaded.load !== load) return { status: "loading" };
  if (loaded.result) return { status: "ready", data: loaded.result.data };
  return { status: "error", retry, retrying: loaded.attempt !== attempt };
}
