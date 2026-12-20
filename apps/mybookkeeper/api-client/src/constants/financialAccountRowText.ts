/** The words a financial account's row shares between the website and the phone. */
export const FINANCIAL_ACCOUNT_ROW_TEXT = {
  syncedFromBank: "Synced from your bank",
  noBalance: "No balance yet",
  balanceAsOf: (date: string) => `as of ${date}`,
  closedOn: (date: string) => `Closed ${date}`,
} as const;
