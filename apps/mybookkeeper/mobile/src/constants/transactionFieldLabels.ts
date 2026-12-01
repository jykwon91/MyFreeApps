import { TRANSACTION_SCOPE_FIELD_LABELS } from "@mybookkeeper/api-client/constants/transactionScopes";
import type { TransactionEditSheet } from "../types/TransactionEditSheet";

/** Field names the add and edit forms and the detail screen share. */
export const TRANSACTION_FIELD_LABELS = {
  taxYear: "Tax year",
  savedVendor: "Saved vendor",
  channel: "Channel",
  paymentMethod: "Payment method",
  taxRelevant: "Include in tax reports",
  taxReports: "Tax reports",
  scheduleE: "Schedule E line",
  capitalImprovement: "Capital improvement",
  capitalImprovementNote: "A one-time project like a remodel or new roof. Left out of Rental ROI averages.",
} as const;

/** Titles of the pick-one sheets in the add and edit forms. */
export const TRANSACTION_SHEET_TITLES: Record<TransactionEditSheet, string> = {
  category: "Category",
  property: "Property",
  savedVendor: TRANSACTION_FIELD_LABELS.savedVendor,
  channel: TRANSACTION_FIELD_LABELS.channel,
  paymentMethod: TRANSACTION_FIELD_LABELS.paymentMethod,
  scope: TRANSACTION_SCOPE_FIELD_LABELS.scope,
  spendingCategory: TRANSACTION_SCOPE_FIELD_LABELS.spendingCategory,
};

export const TAX_REPORT_FACT = {
  included: "Included",
  excluded: "Left out",
} as const;

/** What the personal-category picker says around its choices. */
export const SPENDING_CATEGORY_PICKER = {
  none: "None",
  loading: "Loading your categories…",
  archived: "An archived category",
} as const;

export const SAVED_VENDOR_MESSAGES = {
  unknown: "A saved vendor",
  loading: "Loading your vendors…",
  sheetDescription: "Link this to one of your saved vendors. None takes the link off.",
  loadFailed: "I couldn't load your saved vendors.",
  lookupFailed: "Couldn't load. Tap to retry.",
  retryLabel: "Retry loading the saved vendor",
} as const;
