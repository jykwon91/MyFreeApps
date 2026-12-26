/**
 * Mirrors ``backend/app/core/budget_constants.py``: the cash flow ranges and
 * scopes, in the order the page shows them, the most a monthly budget may be
 * and the first and last month the server answers for.
 */
/** $10,000,000.00 a month, in cents. */
export const BUDGET_AMOUNT_MAX_CENTS = 1_000_000_000;
export const BUDGET_FIRST_MONTH = "2020-01";
export const BUDGET_LAST_MONTH = "2099-12";

export const CASH_FLOW_RANGES = [
  { key: "6m", label: "6M" },
  { key: "12m", label: "12M" },
  { key: "ytd", label: "YTD" },
] as const;

export const CASH_FLOW_DEFAULT_RANGE = "6m" as const;

export const CASH_FLOW_SCOPES = [
  { key: "all", label: "All" },
  { key: "personal", label: "Personal" },
  { key: "rental", label: "Rental" },
  { key: "business", label: "Business" },
] as const;

export const CASH_FLOW_DEFAULT_SCOPE = "all" as const;
