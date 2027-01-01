import type { TransactionPreview } from "./TransactionPreview";

export interface ImportResult {
  imported: number;
  skipped_duplicates: number;
  /** Rows with a date and an amount that I couldn't read, so they weren't imported. */
  unreadable_rows: number;
  format_detected: string;
  /** The first few rows of the file, not all of them. */
  preview: TransactionPreview[];
}
