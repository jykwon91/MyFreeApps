/** The words a failed Savings write can say. */
export interface SavingsWriteWording {
  /** When no answer came, so the write may have gone through. */
  unsure: string;
  /** Any other failure. */
  fallback: string;
  /** A 404, when the thing written to is gone. */
  gone?: string;
}
