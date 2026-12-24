import { useWowSearchParams } from "@mygamingassistant/api-client/wow/hooks/useWowSearchParams";
import { useCallback } from "react";
import { DIRECTIONS_STEP_PARAM, DIRECTIONS_VIEW, DIRECTIONS_VIEW_PARAM } from "../constants/wowDirections";
import type { DirectionsLookState } from "../types/DirectionsLookState";

/** Directions' open view and picked step, in the address so reopening the app finds them (changes replace it). */
export function useDirectionsLook(): DirectionsLookState {
  const [params, setParams] = useWowSearchParams();
  const stepParam = Number(params.get(DIRECTIONS_STEP_PARAM));
  const patch = useCallback(
    (changes: Record<string, string | null>) =>
      setParams(
        (prev) => {
          for (const [key, value] of Object.entries(changes)) {
            if (value === null) prev.delete(key);
            else prev.set(key, value);
          }
          return prev;
        },
        { replace: true },
      ),
    [setParams],
  );
  const stepValue = (step: number | null) => (step === null ? null : String(step));
  return {
    view: params.get(DIRECTIONS_VIEW_PARAM) === DIRECTIONS_VIEW.map ? DIRECTIONS_VIEW.map : DIRECTIONS_VIEW.steps,
    step: Number.isInteger(stepParam) && stepParam >= 1 ? stepParam : null,
    setView: useCallback((view) => patch({ [DIRECTIONS_VIEW_PARAM]: view === DIRECTIONS_VIEW.map ? view : null }), [patch]),
    setStep: useCallback((step) => patch({ [DIRECTIONS_STEP_PARAM]: stepValue(step) }), [patch]),
    showStep: useCallback((step) => patch({ [DIRECTIONS_VIEW_PARAM]: DIRECTIONS_VIEW.map, [DIRECTIONS_STEP_PARAM]: stepValue(step) }), [patch]),
    reset: useCallback(() => patch({ [DIRECTIONS_VIEW_PARAM]: null, [DIRECTIONS_STEP_PARAM]: null }), [patch]),
  };
}
