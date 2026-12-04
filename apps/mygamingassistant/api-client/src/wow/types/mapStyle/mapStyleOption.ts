import type { MapStyle } from "./mapStyle";

/** One segment of the Map / Satellite toggle. */
export interface MapStyleOption {
  value: MapStyle;
  label: string;
}
