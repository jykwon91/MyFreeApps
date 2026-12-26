import type { FinancialAccount } from "../types/financial-account/financial-account";

export type PlaidMatchAccountsState = "loading" | "failed" | "ready";

/**
 * Whether the person's accounts are known well enough to match a bank account to one. Until they are,
 * nothing can be suggested and "add as new" would risk a duplicate, so saving waits: `ready` only once a
 * list (even an empty one) has loaded. A failed refresh over a list already held stays `ready`.
 */
export function plaidMatchAccountsState(
  accounts: readonly FinancialAccount[] | undefined,
  failed: boolean,
): PlaidMatchAccountsState {
  if (accounts !== undefined) return "ready";
  return failed ? "failed" : "loading";
}
