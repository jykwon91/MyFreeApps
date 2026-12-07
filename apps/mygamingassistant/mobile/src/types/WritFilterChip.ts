import { WRIT_FILTER_KIND } from "../constants/wowWrits";
import type { FilterChipSpec } from "./FilterChipSpec";

/** A Writs filter that is on, as its chip names it; `kind` says which filter removes it. */
export interface WritFilterChip extends FilterChipSpec {
  kind: (typeof WRIT_FILTER_KIND)[keyof typeof WRIT_FILTER_KIND];
}
