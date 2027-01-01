import type { FormSkeletonControl } from "./FormSkeletonControl";
import type { FormSkeletonFieldSpec } from "./FormSkeletonFieldSpec";
import type { FormSkeletonParagraph } from "./FormSkeletonParagraph";
import type { FormSkeletonRow } from "./FormSkeletonRow";
import type { FormSkeletonSection } from "./FormSkeletonSection";

/** One thing a form draws, from the top: a control, a control with its words, a paragraph, a row or a section. */
export type FormSkeletonField = FormSkeletonControl | FormSkeletonFieldSpec | FormSkeletonParagraph | FormSkeletonRow | { section: FormSkeletonSection };
