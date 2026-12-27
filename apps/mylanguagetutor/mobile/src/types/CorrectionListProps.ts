import type { CorrectionItem } from "@mylanguagetutor/api-client/types/tutor/correction-item";

export interface CorrectionListProps {
  corrections: CorrectionItem[];
  languageName: string;
  /** The turn the corrections belong to; without it they can't be reported. */
  turnId: string | null;
}
