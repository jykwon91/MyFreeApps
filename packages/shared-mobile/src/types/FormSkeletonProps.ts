import type { FormSkeletonField } from "./FormSkeletonField";

export interface FormSkeletonProps {
  /** The form's fields from the top, in order, as the form draws them. */
  fields: readonly FormSkeletonField[];
  /** What a screen reader says for the whole skeleton. */
  label: string;
  testID?: string;
}
