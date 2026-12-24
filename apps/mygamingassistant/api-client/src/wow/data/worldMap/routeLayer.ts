import type { StepKind } from "../../worldMap/directions";

/** Walking solid, flights dashed, boats, zeppelins and the tram dotted (in map art pixels at zoom 1: "dash gap"). */
export const ROUTE_LEG_DASH: Readonly<Record<StepKind, readonly number[] | null>> = {
  walk: null,
  fly: [14, 9],
  boat: [2, 10],
  zeppelin: [2, 10],
  tram: [2, 10],
};

/** Line widths in map art pixels at zoom 1: the leg, its dark halo, and both for the highlighted leg. */
export const ROUTE_STROKE = { leg: 4, halo: 8, highlightLeg: 6, highlightHalo: 12 } as const;

/** The words the route layer names its marks with (screen readers on the website; the phone's marks are named in its steps). */
export const ROUTE_LAYER_COPY = {
  stop: (number: number, label: string) => `Step ${number}: ${label}`,
  start: (label: string) => `Start: ${label}`,
  destination: (label: string) => `Destination: ${label}`,
} as const;
