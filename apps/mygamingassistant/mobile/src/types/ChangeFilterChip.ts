import type { CHANGE_FILTER_KIND } from "../constants/wowChanges";

/** A Changes filter that is on, as the removable chip above the list shows it. */
export interface ChangeFilterChip {
  kind: (typeof CHANGE_FILTER_KIND)[keyof typeof CHANGE_FILTER_KIND];
  value: string;
  label: string;
}
