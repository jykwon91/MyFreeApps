import type { FormSkeletonField } from "../types/FormSkeletonField";
import type { FormSkeletonHinted } from "../types/FormSkeletonHinted";
import type { FormSkeletonParagraph } from "../types/FormSkeletonParagraph";
import type { FormSkeletonSection } from "../types/FormSkeletonSection";

export function isFormSkeletonParagraph(field: FormSkeletonField): field is FormSkeletonParagraph {
  return typeof field === "object" && "paragraph" in field;
}

export function isFormSkeletonSection(field: FormSkeletonField): field is { section: FormSkeletonSection } {
  return typeof field === "object" && "section" in field;
}

export function isFormSkeletonHinted(field: FormSkeletonField): field is FormSkeletonHinted {
  return typeof field === "object" && "hint" in field;
}

