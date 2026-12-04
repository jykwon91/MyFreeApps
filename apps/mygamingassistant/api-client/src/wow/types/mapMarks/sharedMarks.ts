import type { MapMarks } from "./mapMarks";

/** Marks + route a link shared, on one map — shown read-only, never mixed into the recipient's own. */
export interface SharedMarks {
  mapId: number;
  marks: MapMarks;
}
