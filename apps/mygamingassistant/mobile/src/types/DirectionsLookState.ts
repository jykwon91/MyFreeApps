import type { DirectionsView } from "./DirectionsView";

/** Which view of the directions is open and which step is picked, kept in the address. */
export interface DirectionsLookState {
  view: DirectionsView;
  /** 1-based; null when none is picked. */
  step: number | null;
  /** Counts each "Show on map", so asking again for the step already picked still looks at it. */
  fitRequest: number;
  setView: (view: DirectionsView) => void;
  setStep: (step: number | null) => void;
  /** Shows the map with a step picked (or none), in one change. */
  showStep: (step: number | null) => void;
  /** Directions closed: forget both. */
  reset: () => void;
}
