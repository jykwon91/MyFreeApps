import { useCallback, useEffect, useMemo, useState } from "react";
import { DEFAULT_GEAR_SETTINGS } from "../gear/gearSettings";
import { loadPreBisPlan } from "../lib/preBis/loadPreBisPlan";
import type { GearDataState } from "../types/gearDataState";
import type { GearSettings } from "../types/gearSettings";
import type { PreBisPlan } from "../types/preBis/preBisPlan";

export type PreBisPlanState =
  | { status: "loading" }
  | { status: "ready"; plan: PreBisPlan }
  | { status: "error"; retry: () => void; retrying: boolean };

interface Loaded {
  key: string;
  attempt: number;
  plan: PreBisPlan | null;
}

/**
 * The plan for the settings' class, spec and faction. `load` says what to plan (the pre-raid set by default;
 * Raid preparation passes its resistance gear) and must be the same function every render.
 */
export function usePreBisPlan(data: GearDataState, settings: GearSettings, load: typeof loadPreBisPlan = loadPreBisPlan): PreBisPlanState {
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const retryOwn = useCallback(() => setAttempt((n) => n + 1), []);
  const { classId, specId, faction } = settings;
  const key = `${classId}/${specId}/${faction}`;
  // Only class, spec and faction change the plan.
  const request = useMemo(() => ({ ...DEFAULT_GEAR_SETTINGS, classId, specId, faction }), [classId, specId, faction]);

  useEffect(() => {
    if (data.status !== "ready") return;
    let live = true;
    load(data.list.items, data.gear, request).then(
      (plan) => live && setLoaded({ key, attempt, plan }),
      (error: unknown) => {
        console.warn("Pre-raid plan didn't load", error);
        if (live) setLoaded({ key, attempt, plan: null });
      },
    );
    return () => {
      live = false;
    };
  }, [data, key, attempt, request, load]);

  if (data.status === "error") return { status: "error", retry: data.retry, retrying: data.retrying };
  if (!loaded || loaded.key !== key || data.status !== "ready") return { status: "loading" };
  if (loaded.plan) return { status: "ready", plan: loaded.plan };
  return { status: "error", retry: retryOwn, retrying: loaded.attempt !== attempt };
}
