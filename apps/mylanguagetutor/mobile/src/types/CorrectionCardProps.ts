import type { CorrectionItem } from "@mylanguagetutor/api-client/types/tutor/correction-item";

export interface CorrectionCardProps {
  correction: CorrectionItem;
  languageName: string;
  /** The turn this correction belongs to, and its position in it; without them there is nothing to report. */
  turnId: string | null;
  index: number;
}
