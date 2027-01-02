import type { PlaceProvider } from "../types/place/place-provider";

export const PLACE_PROVIDER = {
  OSM: "osm",
  MANUAL: "manual",
} as const satisfies Record<string, PlaceProvider>;
