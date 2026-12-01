import { PERSONAL_TRANSACTION_SCOPE } from "../constants/transactionScopes";
import type { TransactionScope } from "../types/transaction/TransactionScope";
import type { TransactionType } from "../types/transaction/TransactionType";

/** A spending category only means something on a personal transaction. */
export function showsSpendingCategory(scope: TransactionScope): boolean {
  return scope === PERSONAL_TRANSACTION_SCOPE;
}

/** The category a scope keeps: the one picked on a personal transaction, none on any other. */
export function spendingCategoryFor(scope: TransactionScope, spendingCategoryId: string | null): string | null {
  return showsSpendingCategory(scope) ? spendingCategoryId || null : null;
}

/** Personal spending is never filed under a property, so the picker is only offered on rental and business rows. */
export function showsProperty(scope: TransactionScope): boolean {
  return scope !== PERSONAL_TRANSACTION_SCOPE;
}

/** The property a scope keeps: the one picked on a rental or business transaction, none on a personal one. */
export function propertyFor(scope: TransactionScope, propertyId: string | null): string | null {
  return showsProperty(scope) ? propertyId || null : null;
}

/** Personal spending is never filed under a property, so only rental and business rows need one to be approved. */
export function needsPropertyToApprove(scope: TransactionScope): boolean {
  return scope !== PERSONAL_TRANSACTION_SCOPE;
}

/** Transfers and personal spending never reach a tax report, so the switch isn't offered for them. */
export function showsTaxRelevant(type: TransactionType, scope: TransactionScope): boolean {
  return type !== "transfer" && scope !== PERSONAL_TRANSACTION_SCOPE;
}

/** Only a rental or business expense can be a capital improvement. */
export function showsCapitalImprovement(type: TransactionType, scope: TransactionScope): boolean {
  return type === "expense" && scope !== PERSONAL_TRANSACTION_SCOPE;
}

/** What goes to the server for "include in tax reports": off wherever the switch isn't offered. */
export function taxRelevantFor(type: TransactionType, scope: TransactionScope, taxRelevant: boolean): boolean {
  return showsTaxRelevant(type, scope) ? taxRelevant : false;
}
