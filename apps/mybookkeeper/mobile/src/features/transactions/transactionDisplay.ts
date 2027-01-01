import { TRANSACTION_ACCOUNT_MESSAGES } from "@mybookkeeper/api-client/constants/transactionAccountMessages";
import { transactionAccountLabel } from "@mybookkeeper/api-client/utils/transactionAccountLabel";
import { PERSONAL_TRANSFER_LABELS } from "@mybookkeeper/api-client/constants/personalTransferLabels";
import { CAPITAL_IMPROVEMENT_LABEL } from "@mybookkeeper/api-client/constants/capitalImprovementLabels";
import { PROPERTY_SPLIT_LABELS } from "@mybookkeeper/api-client/constants/propertySplitLabels";
import { isSplit, splitDetail } from "@mybookkeeper/api-client/utils/propertySplit";
import { TRANSACTION_SORT_FIELDS } from "@mybookkeeper/api-client/constants/transactionSort";
import type { Property } from "@mybookkeeper/api-client/types/property/property";
import type { SortDirection } from "@mybookkeeper/api-client/types/sort/SortDirection";
import type { TaxRelevantChoice } from "@mybookkeeper/api-client/types/transaction/TaxRelevantChoice";
import type { TransactionSortField } from "@mybookkeeper/api-client/types/transaction/TransactionSortField";
import { taxRelevantParam } from "@mybookkeeper/api-client/utils/taxRelevantParam";
import type { Transaction } from "@mybookkeeper/api-client/types/transaction/transaction";
import type { TransactionStatus } from "@mybookkeeper/api-client/types/transaction/TransactionStatus";
import { formatCurrency } from "@platform/core/utils/currency";
import { POSSIBLE_DUPLICATE_LABEL } from "../../constants/duplicates";
import { SORT_DIRECTIONS } from "../../constants/sortSheet";
import { TAX_FILTER, TRANSACTION_PERIOD, TRANSACTION_PERIOD_OPTIONS, TRANSACTION_VIEW } from "../../constants/transactionFilters";
import { fullDateLabel, monthName } from "../../lib/localDate";
import type { TransactionFilters } from "../../types/TransactionFilters";
import { formatTag } from "@platform/core/utils/tag";

const STATUS_LABELS: Record<TransactionStatus, string> = {
  pending: "Pending",
  needs_review: "Needs review",
  unverified: "Unverified",
  duplicate: POSSIBLE_DUPLICATE_LABEL,
  approved: "Approved",
  personal_transfer: PERSONAL_TRANSFER_LABELS.markOnCard,
};

export function statusLabel(status: TransactionStatus): string {
  return STATUS_LABELS[status];
}

export function isReviewable(status: TransactionStatus): boolean {
  return status === "pending" || status === "needs_review" || status === "unverified";
}

export function transactionName(transaction: Transaction): string {
  return transaction.vendor || transaction.description || "Untitled transaction";
}

/** Properties may not have loaded, and a row with a property must never read as having none. */
export function propertyLabel(propertyId: string | null, properties: readonly Property[]): string {
  if (propertyId === null) return "No property";
  return properties.find((property) => property.id === propertyId)?.name ?? "A property";
}

/** The account line of a row, or null until the accounts are here: before that, every account would read as deleted. */
export function rowAccountName(
  transaction: Pick<Transaction, "account_id" | "transfer_to_account_id">,
  accountNames: ReadonlyMap<string, string> | null,
): string | null {
  return accountNames ? transactionAccountLabel(transaction, accountNames, TRANSACTION_ACCOUNT_MESSAGES.unknown) : null;
}

/** A split row reads "Split 3 ways" where another row names its property. */
export function rowPropertyName(
  transaction: Pick<Transaction, "property_id" | "property_splits">,
  nameOf: (propertyId: string) => string | null,
): string | null {
  if (isSplit(transaction)) return PROPERTY_SPLIT_LABELS.splitWays(transaction.property_splits.length);
  return transaction.property_id ? nameOf(transaction.property_id) : null;
}

/** The detail's Property line: each share of a split, else the one property. */
export function transactionPropertyLabel(
  transaction: Pick<Transaction, "property_id" | "property_splits">,
  properties: readonly Property[],
): string {
  if (!isSplit(transaction)) return propertyLabel(transaction.property_id, properties);
  const names = new Map(properties.map((property) => [property.id, property.name]));
  return `${PROPERTY_SPLIT_LABELS.splitWays(transaction.property_splits.length)}: ${splitDetail(transaction.property_splits, names)}`;
}

/** Editing a split row: it stays split until a property is picked, which ends the split. */
export function keepsSplit(original: Pick<Transaction, "property_splits">, propertyId: string | null): boolean {
  return isSplit(original) && propertyId === null;
}

/** "Mar 1, 2026 to Mar 31, 2026" */
export function customRangeLabel(startDate: string, endDate: string): string {
  return `${fullDateLabel(startDate)} to ${fullDateLabel(endDate)}`;
}

/** How the list's summary line names the dates in force: nothing in the review queue or for all time. */
export function periodSummaryLabel(filters: TransactionFilters): string | null {
  if (filters.view === TRANSACTION_VIEW.REVIEW) return null;
  if (filters.month) return monthName(filters.month, "long");
  if (filters.period === TRANSACTION_PERIOD.CUSTOM && filters.startDate && filters.endDate) return customRangeLabel(filters.startDate, filters.endDate);
  if (filters.period === TRANSACTION_PERIOD.ALL) return null;
  return TRANSACTION_PERIOD_OPTIONS.find((option) => option.value === filters.period)?.label ?? null;
}

export function categoryLabel(category: string): string {
  return formatTag(category);
}

// A date with no time: new Date("2025-03-14") is midnight UTC, the day before in the US.
function localDate(isoDate: string): Date {
  const [year = 0, month = 1, day = 1] = isoDate.split("-").map(Number);
  return new Date(year, month - 1, day);
}

export function shortDate(isoDate: string, now: Date = new Date()): string {
  const date = localDate(isoDate);
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    ...(date.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }),
  });
}

export function spokenDate(isoDate: string): string {
  return localDate(isoDate).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
}

/**
 * Money in is positive. An expense with a negative amount is a refund, so it's money in.
 * A transfer moves your own money between your accounts: neither in nor out, so zero.
 */
function signedAmount(transaction: Transaction): number {
  const amount = Number(transaction.amount);
  if (transaction.transaction_type === "transfer") return 0;
  return transaction.transaction_type === "income" ? amount : -amount;
}

export function isMoneyIn(transaction: Transaction): boolean {
  return signedAmount(transaction) > 0;
}

/** Goes by whole cents: a total can carry a rounding residue that would read as "−$0.00". */
export function moneySign(value: number): number {
  return Math.sign(Math.round(value * 100));
}

export function signedMoney(value: number): string {
  const sign = moneySign(value) > 0 ? "+" : moneySign(value) < 0 ? "\u2212" : "";
  return `${sign}${formatCurrency(Math.abs(value))}`;
}

/** A transfer shows its plain amount, unsigned. */
export function displayAmount(transaction: Transaction): string {
  if (transaction.transaction_type === "transfer") return formatCurrency(Math.abs(Number(transaction.amount)));
  return signedMoney(signedAmount(transaction));
}

export function spokenMoney(value: number): string {
  const cents = Math.round(Math.abs(value) * 100);
  const dollars = Math.floor(cents / 100);
  const rest = cents % 100;
  const dollarWords = `${dollars.toLocaleString("en-US")} ${dollars === 1 ? "dollar" : "dollars"}`;
  return rest === 0 ? dollarWords : `${dollarWords} and ${rest} ${rest === 1 ? "cent" : "cents"}`;
}

export function spokenSignedMoney(value: number): string {
  return `${moneySign(value) < 0 ? "minus " : ""}${spokenMoney(value)}`;
}

/** Only negative income is money going out of income: a negative expense is said as a refund. */
export function spokenAmount(transaction: Transaction): string {
  const amount = Number(transaction.amount);
  const money = spokenMoney(amount);
  return transaction.transaction_type === "income" && amount < 0 ? `minus ${money}` : money;
}

/** Screen readers skip or misread a minus sign, so the words carry the direction. */
export function spokenKind(transaction: Transaction): string {
  // A transfer's only category is "Transfer": saying the type too would repeat it.
  if (transaction.transaction_type === "transfer") return categoryLabel(transaction.category);
  const isRefund = transaction.transaction_type === "expense" && Number(transaction.amount) < 0;
  return `${categoryLabel(transaction.category)} ${isRefund ? "refund" : transaction.transaction_type}`;
}

export function rowAccessibilityLabel(transaction: Transaction, propertyName: string | null, accountName: string | null = null): string {
  return [
    spokenKind(transaction),
    transactionName(transaction),
    spokenAmount(transaction),
    spokenDate(transaction.transaction_date),
    propertyName,
    accountName,
    transaction.status === "approved" ? null : statusLabel(transaction.status).toLowerCase(),
    transaction.is_capital_improvement ? CAPITAL_IMPROVEMENT_LABEL.toLowerCase() : null,
  ]
    .filter(Boolean)
    .join(", ");
}

export function taxFilterLabel(choice: TaxRelevantChoice): string {
  return taxRelevantParam(choice) ? TAX_FILTER.included : TAX_FILTER.leftOut;
}

/** "Amount, ascending": how a list ordered other than newest first says so. */
export function sortLabel(field: TransactionSortField, direction: SortDirection): string {
  const fieldName = TRANSACTION_SORT_FIELDS.find((option) => option.value === field)?.label ?? field;
  const directionName = SORT_DIRECTIONS.find((option) => option.value === direction)?.label ?? direction;
  return `${fieldName}, ${directionName.toLowerCase()}`;
}
