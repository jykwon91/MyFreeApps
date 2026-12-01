import type { TransactionScope } from "../types/transaction/TransactionScope";

/** In the order a picker lists them; personal first because most bank accounts are. */
export const TRANSACTION_SCOPES: readonly TransactionScope[] = ["personal", "rental", "business"];

/** Personal spending is never filed under a property. */
export const PERSONAL_TRANSACTION_SCOPE: TransactionScope = "personal";

/** What a new transaction starts as. */
export const DEFAULT_TRANSACTION_SCOPE: TransactionScope = "rental";

export const TRANSACTION_SCOPE_LABELS: Record<TransactionScope, string> = {
  personal: "Personal",
  rental: "Rental",
  business: "Business",
};

/** The transaction form's Scope choices and the list's scope filter, in the order the website shows them. */
export const TRANSACTION_SCOPE_CHOICES: readonly { value: TransactionScope; label: string }[] = [
  { value: "rental", label: TRANSACTION_SCOPE_LABELS.rental },
  { value: "business", label: TRANSACTION_SCOPE_LABELS.business },
  { value: "personal", label: TRANSACTION_SCOPE_LABELS.personal },
];

/** What the scope and spending-category fields are called on the transaction form. */
export const TRANSACTION_SCOPE_FIELD_LABELS = {
  scope: "Scope",
  spendingCategory: "Personal category",
} as const;
