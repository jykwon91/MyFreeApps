import type { BEAST_FILTER_KIND } from "../constants/wowHunterPets";

/** A beast filter from the sheet that is on, as the removable chip above the list shows it. */
export interface BeastFilterChip {
  kind: (typeof BEAST_FILTER_KIND)[keyof typeof BEAST_FILTER_KIND];
  value: string;
  label: string;
}
