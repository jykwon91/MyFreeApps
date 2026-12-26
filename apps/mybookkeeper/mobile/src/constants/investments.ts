import { unsureRepeatableMessage } from "@platform/core/utils/unsureRepeatableMessage";

/** Words the phone's Investments screen adds to the website's (HOLDINGS_MESSAGES). */
export const INVESTMENTS_SCREEN_MESSAGES = {
  loadFailedHeading: "I couldn't load your investments.",
  loadFailedBody: "Want me to try again?",
  noAccountsHeading: "No investment accounts yet.",
  noAccountsBody: "Brokerage, retirement and HSA accounts show up here once they're set up.",
  noHoldingsHeading: "Nothing here yet.",
  totalsTitle: "Totals",
  valueNotAvailable: "Value not available",
  totalValueNotAvailable: "Not available",
  valuePartialCoverage: "Holdings without a value aren't counted.",
  priceNotAvailable: "Price not available",
  sharesNotAvailable: "Shares not available",
  costBasisMissing: "Cost basis not entered",
  notEntered: "Not entered",
  gainLossNotAvailable: "Not available",
  shareNotAvailable: "Share not available",
  editHint: "Opens the holding to edit",
  noGainOrLoss: "No gain or loss",
  gainOf: (percent: string | null) => (percent === null ? "A gain" : `A gain of ${percent}`),
  lossOf: (percent: string | null) => (percent === null ? "A loss" : `A loss of ${percent}`),
  gainAmount: (amount: string, percent: string | null) => `A gain of ${amount}${percent === null ? "" : ` (${percent})`}`,
  lossAmount: (amount: string, percent: string | null) => `A loss of ${amount}${percent === null ? "" : ` (${percent})`}`,
  sharesAt: (shares: string, price: string) => `${shares} shares at ${price}`,
  sharesOnly: (shares: string) => `${shares} shares`,
  priceIs: (price: string) => `Price ${price}`,
  priceFrom: (date: string) => `Price from ${date}`,
  oldPriceFrom: (date: string) => `Old price from ${date}`,
  costBasisIs: (amount: string) => `Cost basis ${amount}`,
  ofValueShown: (share: string) => `${share} of the value shown`,
  spokenShare: (percent: number) => `${percent < 0 ? "minus " : ""}${Math.abs(percent).toFixed(1)} percent`,
  announceHoldings: (account: string, value: string, extras: ReadonlyArray<string | null>) => [account, `value ${value}`, ...extras].filter(Boolean).join(", "),
  announceNoHoldings: (account: string) => `${account}, no holdings yet`,
  announceCouldntLoad: (account: string) => `${account}, couldn't load`,
  announceValueUnknown: "not available",
  announceValuePartial: "holdings without a value aren't counted",
  announceUp: (amount: string) => `up ${amount}`,
  announceDown: (amount: string) => `down ${amount}`,
  announceFlat: "no gain or loss",
  tickerPlaceholder: "VTI",
  ambiguousNumber: (decimalSeparator: string) => `Type it without the dot, or use "${decimalSeparator}" for decimals, like 0${decimalSeparator}125.`,
  keypadNumberExample: (decimalSeparator: string) => `Enter a number like 12${decimalSeparator}5.`,
  spokenDollars: (amount: string) => `${amount} dollars`,
  removeHolding: "Remove holding",
  cancel: "Cancel",
  removing: "Removing...",
  removeKeep: "Keep",
  removeGone: "That holding is already gone.",
} as const;

/** What a failed holding write says; the server's own wording can be a developer string, so only a 422's reason is shown. */
export const HOLDING_WRITE_MESSAGES = {
  viewOnly: "You have view-only access, so I can't save this.",
  demo: "This is a demo workspace, so I can't save changes here.",
  gone: "That holding is gone, so I can't save it.",
  accountGone: "That account is gone. Pick another account.",
  noAccountLeft: "That account is gone, and there is no other account to add to.",
  addUnsure: "I'm not sure that was added: I may not have heard back, or something went wrong on my side. Check your holdings before trying again, so you don't end up with two.",
  saveUnsure: unsureRepeatableMessage("the change saved"),
  removeRefused: "I can't remove that holding.",
  removeUnsure: unsureRepeatableMessage("that was removed"),
  removeFailed: "I couldn't remove that holding.",
  other: "I couldn't save that holding.",
} as const;

/** Where the screen's links go, inside the app. */
export const INVESTMENTS_ROUTES = { financialAccounts: "/financial-accounts" } as const;

/** Placeholders in the loading skeleton, mirroring the loaded cards. */
export const INVESTMENTS_SKELETON_TOTAL_ROWS = ["value", "cost", "gain"];
export const INVESTMENTS_SKELETON_ALLOCATION_ROWS = ["a", "b", "c"];
export const INVESTMENTS_SKELETON_HOLDING_ROWS = ["a", "b", "c", "d"];

/** The accounts a person picks between: every one together has this value. */
export const ALL_INVESTMENT_ACCOUNTS = "all-accounts";
