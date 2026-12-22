import type { MapListItem } from "./MapListItem";

/** A section of the World Map's List tab. */
export interface MapListSection {
  key: string;
  /** Null for the notes above the sections. */
  title: string | null;
  data: MapListItem[];
}
