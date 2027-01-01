import type { ClassificationFields } from "./classificationFields";

export interface ReviewLineupActionCallbacks {
  /** Called with the classifier's new suggestions after a successful Re-classify. */
  onReclassified: (fields: ClassificationFields) => void;
  /** Called after the lineup was hidden. */
  onHidden: () => void;
}
