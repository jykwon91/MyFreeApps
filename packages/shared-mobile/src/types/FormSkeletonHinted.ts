import type { FormSkeletonControl } from "./FormSkeletonControl";

/** A control with the line of help text the form draws under it; the words are the form's own, so they wrap the same. */
export interface FormSkeletonHinted {
  control: FormSkeletonControl;
  hint: string;
  /** The hint's text size: the form's `FormField` hints are `xs`, the notes it draws under a list of options `sm`. */
  hintSize?: "xs" | "sm";
}
