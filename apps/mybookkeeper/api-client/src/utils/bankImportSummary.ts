import { formatCount } from "@platform/core/utils/count";
import { BANK_IMPORT_UNREADABLE_ADVICE } from "../constants/bankImport";
import type { ImportResult } from "../types/transaction/ImportResult";

/** "Imported 12 transactions, 3 duplicates skipped": the same words on the website and the phone. */
export function bankImportSummary(result: ImportResult): string {
  const parts = [`Imported ${formatCount(result.imported, "transaction")}`];
  if (result.skipped_duplicates > 0) parts.push(`${formatCount(result.skipped_duplicates, "duplicate")} skipped`);
  const summary = parts.join(", ");
  const unreadable = unreadableRowsNote(result);
  return unreadable ? `${summary}. ${unreadable}` : summary;
}

/** What to do about the rows that weren't imported, or null when every row was read. */
export function unreadableRowsNote(result: ImportResult): string | null {
  if (!result.unreadable_rows) return null;
  return `I couldn't read ${formatCount(result.unreadable_rows, "row")}. ${BANK_IMPORT_UNREADABLE_ADVICE}`;
}
