/** The accounts a transaction moved money in, as a form keeps them: an account's id, or null for none. */
export interface TransactionAccountValues {
  /** Where the money moved; on a transfer, where it left. */
  accountId: string | null;
  /** Where a transfer arrived; only meaningful while the type is transfer. */
  transferToAccountId: string | null;
}
