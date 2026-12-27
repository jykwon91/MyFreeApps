export const RENTAL_ROI_MESSAGES = {
  title: "Rental ROI",
  backTitle: "More",
  loading: "Loading your rental ROI",
  targetLabel: "Target cash-on-cash return (%)",
  targetInvalid: (decimalSeparator: string) => `Use a percentage from 0 to 100, like 7${decimalSeparator}5.`,
  basedOn: "Based on your last 12 months of approved transactions.",
  updatingLabel: "Updating…",
  details: "Details",
  hideDetails: "Hide details",
  detailsHintFor: (name: string) => `Show cost breakdown for ${name}`,
  hideDetailsHintFor: (name: string) => `Hide cost breakdown for ${name}`,
  allProperties: "All properties",
  breakEven: "Break-even",
  target: "Target",
  actual: "Actual",
  gap: "Gap",
  basedOnMonths: (n: number) => `Based on ${n} month${n === 1 ? "" : "s"}`,
  gapVsBreakEven: (words: string) => `${words} vs. break-even`,
  avgMonths: (n: number) => `Average of ${n} month${n === 1 ? "" : "s"}`,
  cashOnCash: "Cash-on-cash return",
  capRate: "Cap rate",
  unassigned: (amount: string) => `${amount}/mo of revenue isn't tied to a property.`,
  assignTransactions: "Assign it in Transactions",
  addPurchasePrice: "Add purchase price",
  addLoanOriginalAmount: "Add the loan's original amount",
  addMortgage: "Add mortgage",
  addLoan: "Add a loan",
  mortgageFromTransactions: "Mortgage estimated from transactions",
  mortgageNone: "No mortgage found — costs exclude it.",
  couldntLoad: "I couldn't load your rental ROI. Want me to try again?",
  checkConnection: "It might be the connection, or I might need a minute.",
  tryAgain: "Try again",
  nonePropertiesHeading: "Add a property to see what it needs to earn each month.",
  nonePropertiesAction: "Go to Properties",
  noneTransactionsHeading: "No approved transactions in the last 12 months yet.",
  noneTransactionsAction: "Go to Transactions",
} as const;

/** Skeleton row count for the property cards. */
export const RENTAL_ROI_SKELETON_CARDS = [0, 1, 2] as const;

/** Least width of the target input at the default text size; it grows with the text size so the typed number is never cut off. */
export const RENTAL_ROI_TARGET_INPUT_MIN_WIDTH = 72;
