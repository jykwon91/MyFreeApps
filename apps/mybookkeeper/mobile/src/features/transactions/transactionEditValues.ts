import { MAX_TAX_RETURN_YEAR, MIN_TAX_RETURN_YEAR } from "@mybookkeeper/api-client/constants/taxReturnYears";
import type { Property } from "@mybookkeeper/api-client/types/property/property";
import type { Transaction } from "@mybookkeeper/api-client/types/transaction/transaction";
import type { TransactionType } from "@mybookkeeper/api-client/types/transaction/TransactionType";
import { propertyFor, spendingCategoryFor } from "@mybookkeeper/api-client/utils/transactionScopeRules";
import { categoriesForType } from "@mybookkeeper/api-client/utils/categoriesForType";
import { isAllowedTaxYear } from "@mybookkeeper/api-client/utils/transactionTaxYear";
import { decimalTextForKeypad } from "@mybookkeeper/api-client/utils/decimalTextForKeypad";
import { moneyInputError } from "@mybookkeeper/api-client/utils/moneyInputError";
import { normalizeMoneyText } from "@mybookkeeper/api-client/utils/normalizeMoneyText";
import type { DecimalSeparator } from "@platform/core/types/text/decimal-separator";
import type { TransactionEditValues } from "../../types/TransactionEditValues";

const YEAR_PATTERN = /^\d{4}$/;

/** The amount opens in the keypad's own decimal mark ("84,20" on a comma keypad): a "." amount there would read "84.205" as 84,205 once a digit is typed. */
export function toEditValues(transaction: Transaction, decimalSeparator: DecimalSeparator): TransactionEditValues {
  return {
    date: transaction.transaction_date,
    taxYear: String(transaction.tax_year),
    vendor: transaction.vendor ?? "",
    vendorId: transaction.vendor_id,
    amount: decimalTextForKeypad(transaction.amount, decimalSeparator),
    type: transaction.transaction_type,
    category: transaction.category,
    propertyId: transaction.property_id,
    accountId: transaction.account_id,
    transferToAccountId: transaction.transfer_to_account_id,
    description: transaction.description ?? "",
    channel: transaction.channel ?? "",
    paymentMethod: transaction.payment_method ?? "",
    taxRelevant: transaction.tax_relevant,
    isCapitalImprovement: transaction.is_capital_improvement ?? false,
    scope: transaction.transaction_scope,
    spendingCategoryId: transaction.spending_category_id ?? null,
  };
}

/** The list for this type, plus the row's own value if it's one the list doesn't offer. */
export function categoryChoices(type: TransactionType, current: string): string[] {
  const list = categoriesForType(type);
  return list.includes(current) ? [...list] : [current, ...list];
}

export function categoryFitsType(type: TransactionType, category: string): boolean {
  return categoriesForType(type).includes(category);
}

/** The stored amount left as it opened (in the keypad's own mark), or retyped as the same number ("84.2" for "84.20"). A stored refund is negative, which can't be typed, so it's matched as text. */
function isSameAmount(text: string, original: Transaction, decimalSeparator: DecimalSeparator): boolean {
  if (text.trim() === decimalTextForKeypad(original.amount, decimalSeparator)) return true;
  const amount = normalizeMoneyText(text, decimalSeparator);
  return amount !== undefined && amount !== "" && Number(amount) === Number(original.amount);
}

export function amountError(values: TransactionEditValues, original: Transaction, decimalSeparator: DecimalSeparator): string | undefined {
  if (isSameAmount(values.amount, original, decimalSeparator)) return undefined;
  return moneyInputError(values.amount, decimalSeparator);
}

/** Only a changed year is checked. A stored year is always valid, because the database enforces its range (chk_txn_tax_year), so only a year typed in here can be out of range. */
export function taxYearError(values: TransactionEditValues, original: Transaction): string | undefined {
  const year = values.taxYear.trim();
  if (year === String(original.tax_year)) return undefined;
  if (YEAR_PATTERN.test(year) && isAllowedTaxYear(Number(year))) return undefined;
  return `Use a year from ${MIN_TAX_RETURN_YEAR} to ${MAX_TAX_RETURN_YEAR}.`;
}

/** Only what changed: editing one field must not rewrite the others, or teach a rule by accident. A changed amount goes as "1234.56" however it was typed. */
export function changedFields(values: TransactionEditValues, original: Transaction, decimalSeparator: DecimalSeparator): Partial<Transaction> {
  const changes: Partial<Transaction> = {};
  const vendor = values.vendor.trim();
  const description = values.description.trim();
  const taxYear = Number(values.taxYear.trim());
  if (values.date !== original.transaction_date) changes.transaction_date = values.date;
  if (taxYear !== original.tax_year) changes.tax_year = taxYear;
  if (values.vendorId !== original.vendor_id) changes.vendor_id = values.vendorId;
  if (vendor !== (original.vendor ?? "")) changes.vendor = vendor || null;
  if (description !== (original.description ?? "")) changes.description = description || null;
  if (!isSameAmount(values.amount, original, decimalSeparator)) changes.amount = normalizeMoneyText(values.amount, decimalSeparator) ?? "";
  if (values.type !== original.transaction_type) changes.transaction_type = values.type;
  if (values.category !== original.category) changes.category = values.category;
  // A personal row has no property, so one picked before the scope changed is never sent.
  const propertyId = propertyFor(values.scope, values.propertyId);
  if (propertyId !== original.property_id) changes.property_id = propertyId;
  if (values.accountId !== original.account_id) changes.account_id = values.accountId;
  // Only a transfer arrives somewhere, so a row moved out of transfer sends its destination cleared.
  const transferToAccountId = values.type === "transfer" ? values.transferToAccountId : null;
  if (transferToAccountId !== original.transfer_to_account_id) changes.transfer_to_account_id = transferToAccountId;
  // Empty goes as null, the way the website sends a cleared choice.
  if (values.channel !== (original.channel ?? "")) changes.channel = values.channel || null;
  if (values.paymentMethod !== (original.payment_method ?? "")) changes.payment_method = values.paymentMethod || null;
  if (values.taxRelevant !== original.tax_relevant) changes.tax_relevant = values.taxRelevant;
  if (values.isCapitalImprovement !== (original.is_capital_improvement ?? false)) changes.is_capital_improvement = values.isCapitalImprovement;
  if (values.scope !== original.transaction_scope) changes.transaction_scope = values.scope;
  // A category only belongs to a personal row, so a row moved out of personal sends its category cleared along with the scope.
  const spendingCategoryId = spendingCategoryFor(values.scope, values.spendingCategoryId);
  if (spendingCategoryId !== (original.spending_category_id ?? null)) changes.spending_category_id = spendingCategoryId;
  return changes;
}

/** Active properties, plus the row's own property if it has since been retired. */
export function selectableProperties(properties: readonly Property[], currentId: string | null): Property[] {
  return properties.filter((property) => property.is_active || property.id === currentId);
}
