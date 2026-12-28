import type { FormSkeletonControl } from "./FormSkeletonControl";

/**
 * A control with the words the form draws around it. The words are the form's own, so they wrap to the same lines on
 * the phone's text size: without them a label is one line, which a long label at a large text size is not.
 */
export interface FormSkeletonFieldSpec {
  control: FormSkeletonControl;
  /** The label over the control; for a switch, the words beside it; for a button, its text. */
  label?: string;
  /** Draws the asterisk the form puts after a required field's label. */
  required?: boolean;
  /** What a picker shows as its value, when it is the same on every record. */
  value?: string;
  /** The line of help text under the control. */
  hint?: string;
  /** The hint's text size: a `FormField` hint is `xs`, the notes under a list of options and a date `sm`. */
  hintSize?: "xs" | "sm";
}
