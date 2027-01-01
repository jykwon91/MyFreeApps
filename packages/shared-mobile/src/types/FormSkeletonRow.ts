import type { FormSkeletonRowItem } from "./FormSkeletonRowItem";

/** Fields side by side, as a form puts a state and a ZIP code. */
export interface FormSkeletonRow {
  row: readonly FormSkeletonRowItem[];
}
