import type { Transaction } from "../types/transaction/transaction";

/**
 * Whether a transaction can offer "count this payee as a mortgage or a loan": writers only, and never for money in,
 * a duplicate or a personal transfer, none of which is money out. Shared by the website and the phone.
 */
export function canTagLoanPayee(transaction: Pick<Transaction, "transaction_type" | "status">, canWrite: boolean): boolean {
  return (
    canWrite &&
    transaction.transaction_type !== "income" &&
    transaction.status !== "duplicate" &&
    transaction.status !== "personal_transfer"
  );
}
