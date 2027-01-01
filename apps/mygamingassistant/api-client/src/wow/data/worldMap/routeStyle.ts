import type { StepKind } from "../../worldMap/directions";

/** Walking solid, flights dashed, boats, zeppelins and the tram dotted ("dash gap", in map art pixels at zoom 1 on the website and screen points on the phone: both divide by the map's scale). */
export const ROUTE_LEG_DASH: Readonly<Record<StepKind, readonly number[] | null>> = {
  walk: null,
  fly: [14, 9],
  boat: [2, 10],
  zeppelin: [2, 10],
  tram: [2, 10],
};

/** Line widths, in the same units as the dashes: the leg, its dark halo, and both for the highlighted leg. */
export const ROUTE_STROKE = { leg: 4, halo: 8, highlightLeg: 6, highlightHalo: 12 } as const;
