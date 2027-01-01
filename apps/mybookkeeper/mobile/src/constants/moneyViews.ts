import type { CashFlowScope } from "@mybookkeeper/api-client/types/cash-flow/cash-flow-scope";

/** Words shared by the cash flow and monthly expenses screens. */
export const MONEY_VIEWS_MESSAGES = {
  tryAgain: "Try again",
  retrying: "Trying again...",
  scopeSpoken: { all: "All money", personal: "Personal", rental: "Rental", business: "Business" } satisfies Record<CashFlowScope, string>,
} as const;
