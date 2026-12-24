import { useWowSearchParams } from "@mygamingassistant/api-client/wow/hooks/useWowSearchParams";
import { useCallback, useMemo, useState } from "react";
import { DIRECTIONS_STEP_PARAM, DIRECTIONS_VIEW, DIRECTIONS_VIEW_PARAM } from "../constants/wowDirections";
import type { DirectionsLookState } from "../types/DirectionsLookState";
import { usePatchParams } from "./usePatchParams";

const stepValue = (step: number | null) => (step === null ? null : String(step));

/** Directions' open view and picked step, in the address so reopening the app finds them (changes replace it). */
export function useDirectionsLook(): DirectionsLookState {
  const [params] = useWowSearchParams();
  const patch = usePatchParams();
  const [fitRequest, setFitRequest] = useState(0);
  const stepParam = Number(params.get(DIRECTIONS_STEP_PARAM));
  const view = params.get(DIRECTIONS_VIEW_PARAM) === DIRECTIONS_VIEW.map ? DIRECTIONS_VIEW.map : DIRECTIONS_VIEW.steps;
  const step = Number.isInteger(stepParam) && stepParam >= 1 ? stepParam : null;
  const setView = useCallback((next: typeof view) => patch({ [DIRECTIONS_VIEW_PARAM]: next === DIRECTIONS_VIEW.map ? next : null }), [patch]);
  const setStep = useCallback((next: number | null) => patch({ [DIRECTIONS_STEP_PARAM]: stepValue(next) }), [patch]);
  const showStep = useCallback(
    (next: number | null) => {
      setFitRequest((count) => count + 1);
      patch({ [DIRECTIONS_VIEW_PARAM]: DIRECTIONS_VIEW.map, [DIRECTIONS_STEP_PARAM]: stepValue(next) });
    },
    [patch],
  );
  const reset = useCallback(() => patch({ [DIRECTIONS_VIEW_PARAM]: null, [DIRECTIONS_STEP_PARAM]: null }), [patch]);
  return useMemo(() => ({ view, step, fitRequest, setView, setStep, showStep, reset }), [view, step, fitRequest, setView, setStep, showStep, reset]);
}
