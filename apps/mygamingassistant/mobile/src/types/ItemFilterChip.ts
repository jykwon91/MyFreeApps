import type { ITEM_FILTER_KIND } from "../constants/wowItems";

/** An item filter that is on, as the removable chip above the list shows it. */
export interface ItemFilterChip {
  kind: (typeof ITEM_FILTER_KIND)[keyof typeof ITEM_FILTER_KIND];
  /** The chip's value; for a level bound, the number as text. */
  value: string;
  label: string;
}
