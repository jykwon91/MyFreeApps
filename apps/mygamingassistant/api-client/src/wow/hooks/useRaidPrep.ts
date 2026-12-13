import { useCallback, useEffect, useState } from "react";
import { loadRaidPrep, type RaidPrepBundle } from "../lib/raidPrep/loadRaidPrep";

export type RaidPrepState =
  | { status: "loading" }
  | ({ status: "ready" } & RaidPrepBundle)
  | { status: "error"; retry: () => void; retrying: boolean };

/** The Raid preparation page's data; loads again on retry. */
export function useRaidPrep(): RaidPrepState {
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<{ attempt: number; bundle: RaidPrepBundle | null } | null>(null);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  useEffect(() => {
    let live = true;
    loadRaidPrep().then(
      (bundle) => live && setLoaded({ attempt, bundle }),
      () => live && setLoaded({ attempt, bundle: null }),
    );
    return () => {
      live = false;
    };
  }, [attempt]);

  if (!loaded) return { status: "loading" };
  if (loaded.bundle) return { status: "ready", ...loaded.bundle };
  return { status: "error", retry, retrying: loaded.attempt !== attempt };
}
