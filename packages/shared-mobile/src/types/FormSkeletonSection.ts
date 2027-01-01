import type { FormSkeletonField } from "./FormSkeletonField";

/** A heading over a group of fields, set off by a rule, as a form draws a block of related fields. */
export interface FormSkeletonSection {
  heading: string;
  fields: readonly FormSkeletonField[];
}
