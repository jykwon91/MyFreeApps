/**
 * The bank transaction is the record: when a side of a duplicate pair came from the bank, the
 * record that is kept takes the bank's amount and date, so there is nothing to choose for those.
 * The server applies this; this file only says so (which side it is: ``bankRecordSide``).
 */
import { formatCurrency } from "@platform/core/utils/currency";
import { format, parseISO } from "date-fns";
import type { DuplicateTransaction } from "../types/transaction/DuplicateTransaction";
import { bankRecordSide } from "./mergeDefaults";

export function bankRecordNote(txnA: DuplicateTransaction, txnB: DuplicateTransaction): string | null {
  const side = bankRecordSide(txnA, txnB);
  if (side === null) return null;
  const bank = side === "a" ? txnA : txnB;
  const record = `${formatCurrency(Number(bank.amount))} on ${format(parseISO(bank.transaction_date), "MMM d, yyyy")}`;
  if (txnA.is_bank_linked && txnB.is_bank_linked) {
    return `Both records came from the bank, so each keeps its own amount and date. A merge keeps ${record}.`;
  }
  return `The amount and date come from the bank: ${record}. The record you keep takes them.`;
}
