import type { FormSkeletonField } from "../types/FormSkeletonField";
import type { FormSkeletonFieldSpec } from "../types/FormSkeletonFieldSpec";
import type { FormSkeletonParagraph } from "../types/FormSkeletonParagraph";
import type { FormSkeletonRow } from "../types/FormSkeletonRow";
import type { FormSkeletonSection } from "../types/FormSkeletonSection";

export function isFormSkeletonParagraph(field: FormSkeletonField): field is FormSkeletonParagraph {
  return typeof field === "object" && "paragraph" in field;
}

export function isFormSkeletonSection(field: FormSkeletonField): field is { section: FormSkeletonSection } {
  return typeof field === "object" && "section" in field;
}

export function isFormSkeletonRow(field: FormSkeletonField): field is FormSkeletonRow {
  return typeof field === "object" && "row" in field;
}

export function isFormSkeletonFieldSpec(field: FormSkeletonField): field is FormSkeletonFieldSpec {
  return typeof field === "object" && "control" in field;
}
