import type { FormSkeletonField } from "./FormSkeletonField";

/** One field of a row, taking `flex` shares of the row's width. */
export interface FormSkeletonRowItem {
  flex: number;
  field: FormSkeletonField;
}
