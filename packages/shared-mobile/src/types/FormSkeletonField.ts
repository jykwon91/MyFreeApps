import type { FormSkeletonControl } from "./FormSkeletonControl";
import type { FormSkeletonHinted } from "./FormSkeletonHinted";
import type { FormSkeletonParagraph } from "./FormSkeletonParagraph";
import type { FormSkeletonSection } from "./FormSkeletonSection";

/** One thing a form draws, from the top: a control, a control with its hint, a paragraph, or a section of these. */
export type FormSkeletonField = FormSkeletonControl | FormSkeletonHinted | FormSkeletonParagraph | { section: FormSkeletonSection };
