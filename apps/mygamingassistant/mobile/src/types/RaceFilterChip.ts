import type { RACE_FILTER_KIND } from "../constants/wowRaces";

/** A race filter from the sheet that is on, as the removable chip above the list shows it. */
export interface RaceFilterChip {
  kind: (typeof RACE_FILTER_KIND)[keyof typeof RACE_FILTER_KIND];
  value: string;
  label: string;
}
