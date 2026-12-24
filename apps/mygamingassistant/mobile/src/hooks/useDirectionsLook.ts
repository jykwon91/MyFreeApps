import { useWowSearchParams } from "@mygamingassistant/api-client/wow/hooks/useWowSearchParams";
import { useCallback, useState } from "react";
import { DIRECTIONS_STEP_PARAM, DIRECTIONS_VIEW, DIRECTIONS_VIEW_PARAM } from "../constants/wowDirections";
import { usePatchParams } from "./usePatchParams";
import type { DirectionsLookState } from "../types/DirectionsLookState";

/** Directions' open view and picked step, in the address so reopening the app finds them (changes replace it). */
export function useDirectionsLook(): DirectionsLookState {
  const [params] = useWowSearchParams();
  const stepParam = Number(params.get(DIRECTIONS_STEP_PARAM));
  const patch = usePatchParams();
  const [fitRequest, setFitRequest] = useState(0);
  const stepValue = (step: number | null) => (step === null ? null : String(step));
  return {
    view: params.get(DIRECTIONS_VIEW_PARAM) === DIRECTIONS_VIEW.map ? DIRECTIONS_VIEW.map : DIRECTIONS_VIEW.steps,
    step: Number.isInteger(stepParam) && stepParam >= 1 ? stepParam : null,
    setView: useCallback((view) => patch({ [DIRECTIONS_VIEW_PARAM]: view === DIRECTIONS_VIEW.map ? view : null }), [patch]),
    setStep: useCallback((step) => patch({ [DIRECTIONS_STEP_PARAM]: stepValue(step) }), [patch]),
    fitRequest,
    showStep: useCallback(
      (step) => {
        setFitRequest((count) => count + 1);
        patch({ [DIRECTIONS_VIEW_PARAM]: DIRECTIONS_VIEW.map, [DIRECTIONS_STEP_PARAM]: stepValue(step) });
      },
      [patch],
    ),
    reset: useCallback(() => patch({ [DIRECTIONS_VIEW_PARAM]: null, [DIRECTIONS_STEP_PARAM]: null }), [patch]),
  };
}
