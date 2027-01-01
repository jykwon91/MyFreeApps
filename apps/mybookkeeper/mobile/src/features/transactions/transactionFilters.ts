import { TRANSACTION_TYPES as ALL_TRANSACTION_TYPES } from "@mybookkeeper/api-client/constants/transactionTypes";
import { TRANSACTION_SCOPES } from "@mybookkeeper/api-client/constants/transactionScopes";
import { TAX_RELEVANT_OPTIONS } from "@mybookkeeper/api-client/constants/taxRelevantOptions";
import { TRANSACTION_STATUS_OPTIONS } from "@mybookkeeper/api-client/constants/transactionStatusOptions";
import { TRANSACTION_SORT_FIELDS } from "@mybookkeeper/api-client/constants/transactionSort";
import type { TransactionListParams } from "@mybookkeeper/api-client/types/transaction/TransactionListParams";
import { isUuid } from "@platform/core/utils/isUuid";
import { taxRelevantParam } from "@mybookkeeper/api-client/utils/taxRelevantParam";
import { SORT_DIRECTIONS } from "../../constants/sortSheet";
import { DAY_PATTERN, MONTH_PATTERN, NO_FILTERS, TRANSACTION_PERIOD, TRANSACTION_PERIOD_OPTIONS, TRANSACTION_VIEW, UNASSIGNED_PROPERTY } from "../../constants/transactionFilters";
import { monthBounds } from "../../lib/localDate";
import type { MoneyParams } from "../../types/MoneyParams";
import type { TransactionFilters } from "../../types/TransactionFilters";
import type { TransactionPeriod } from "../../types/TransactionPeriod";

function isoDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function isDay(value: string | undefined): value is string {
  return value !== undefined && DAY_PATTERN.test(value);
}

export function periodRange(period: TransactionPeriod, today: Date): { start_date?: string; end_date?: string } {
  const year = today.getFullYear();
  const month = today.getMonth();
  switch (period) {
    case TRANSACTION_PERIOD.THIS_MONTH:
      return { start_date: isoDate(new Date(year, month, 1)), end_date: isoDate(new Date(year, month + 1, 0)) };
    case TRANSACTION_PERIOD.LAST_MONTH:
      return { start_date: isoDate(new Date(year, month - 1, 1)), end_date: isoDate(new Date(year, month, 0)) };
    case TRANSACTION_PERIOD.THIS_YEAR:
      return { start_date: `${year}-01-01`, end_date: `${year}-12-31` };
    case TRANSACTION_PERIOD.LAST_YEAR:
      return { start_date: `${year - 1}-01-01`, end_date: `${year - 1}-12-31` };
    case TRANSACTION_PERIOD.ALL:
    case TRANSACTION_PERIOD.CUSTOM:
      return {};
  }
}

/** Whether the order differs from newest first, the order the server keeps unless told otherwise. */
export function isSorted(filters: TransactionFilters): boolean {
  return filters.sortBy !== NO_FILTERS.sortBy || filters.sortDir !== NO_FILTERS.sortDir;
}

export function toListParams(filters: TransactionFilters, today: Date): TransactionListParams {
  const params: TransactionListParams = {};
  if (filters.view === TRANSACTION_VIEW.REVIEW) {
    // Something waiting for review is waiting whatever month it's from.
    params.to_review = true;
  } else {
    Object.assign(params, filters.month ? monthBounds(filters.month) : periodRange(filters.period, today));
    if (filters.period === TRANSACTION_PERIOD.CUSTOM && filters.startDate && filters.endDate && !filters.month) {
      params.start_date = filters.startDate;
      params.end_date = filters.endDate;
    }
    if (filters.status) params.status = filters.status;
    if (isSorted(filters)) {
      params.sort_by = filters.sortBy;
      params.sort_dir = filters.sortDir;
    }
  }
  if (filters.type) params.transaction_type = filters.type;
  if (filters.category) params.category = filters.category;
  if (filters.taxRelevant) params.tax_relevant = taxRelevantParam(filters.taxRelevant);
  if (filters.scope) params.transaction_scope = filters.scope;
  if (filters.propertyId === UNASSIGNED_PROPERTY) params.unassigned = true;
  else if (filters.propertyId) params.property_id = filters.propertyId;
  if (filters.accountId) params.account_id = filters.accountId;
  const term = filters.vendor.trim();
  if (term) params.vendor = term;
  return params;
}

/** Everything back to its default, but the view stays, and so does the order on the review queue, where it can't be picked and so can't be put back. */
export function clearedFilters(filters: TransactionFilters): TransactionFilters {
  const order = filters.view === TRANSACTION_VIEW.REVIEW ? { sortBy: filters.sortBy, sortDir: filters.sortDir } : {};
  return { ...NO_FILTERS, view: filters.view, ...order };
}

export function activeFilterCount(filters: TransactionFilters): number {
  return [filters.view !== TRANSACTION_VIEW.REVIEW && (filters.period !== TRANSACTION_PERIOD.ALL || filters.month !== null), filters.view !== TRANSACTION_VIEW.REVIEW && filters.status, filters.type, filters.propertyId, filters.accountId, filters.category, filters.taxRelevant, filters.scope].filter(Boolean).length;
}

export function filtersFromParams(params: Partial<MoneyParams>): TransactionFilters {
  const period = TRANSACTION_PERIOD_OPTIONS.find((option) => option.value === params.period)?.value;
  const { from, to } = params;
  const isCustom = params.period === TRANSACTION_PERIOD.CUSTOM && isDay(from) && isDay(to) && from <= to;
  return {
    view: params.view === TRANSACTION_VIEW.REVIEW ? TRANSACTION_VIEW.REVIEW : TRANSACTION_VIEW.ALL,
    period: isCustom ? TRANSACTION_PERIOD.CUSTOM : (period ?? NO_FILTERS.period),
    month: params.month && MONTH_PATTERN.test(params.month) ? params.month : null,
    startDate: isCustom ? from : null,
    endDate: isCustom ? to : null,
    type: ALL_TRANSACTION_TYPES.find((type) => type === params.type) ?? null,
    propertyId: params.property || null,
    accountId: isUuid(params.account) ? params.account : null,
    category: params.category || null,
    vendor: params.vendor ?? "",
    status: TRANSACTION_STATUS_OPTIONS.find((option) => option.value === params.status)?.value ?? null,
    taxRelevant: TAX_RELEVANT_OPTIONS.find((option) => option.value === params.tax)?.value ?? null,
    scope: TRANSACTION_SCOPES.find((scope) => scope === params.scope) ?? null,
    sortBy: TRANSACTION_SORT_FIELDS.find((option) => option.value === params.sort)?.value ?? NO_FILTERS.sortBy,
    sortDir: SORT_DIRECTIONS.find((option) => option.value === params.order)?.value ?? NO_FILTERS.sortDir,
  };
}

export function filtersToParams(filters: TransactionFilters): Omit<MoneyParams, "segment" | "filter"> {
  return {
    view: filters.view,
    period: filters.period,
    month: filters.month ?? "",
    from: filters.period === TRANSACTION_PERIOD.CUSTOM ? (filters.startDate ?? "") : "",
    to: filters.period === TRANSACTION_PERIOD.CUSTOM ? (filters.endDate ?? "") : "",
    type: filters.type ?? "",
    property: filters.propertyId ?? "",
    account: filters.accountId ?? "",
    category: filters.category ?? "",
    vendor: filters.vendor,
    status: filters.status ?? "",
    tax: filters.taxRelevant ?? "",
    scope: filters.scope ?? "",
    sort: isSorted(filters) ? filters.sortBy : "",
    order: isSorted(filters) ? filters.sortDir : "",
  };
}

/** What the detail screen needs to walk the same filtered list the person is looking at. */
export function reviewLink(id: string, filters: TransactionFilters): string {
  const query = new URLSearchParams({ review: "1" });
  if (filters.type) query.set("type", filters.type);
  if (filters.propertyId) query.set("property", filters.propertyId);
  if (filters.accountId) query.set("account", filters.accountId);
  if (filters.category) query.set("category", filters.category);
  if (filters.taxRelevant) query.set("tax", filters.taxRelevant);
  if (filters.scope) query.set("scope", filters.scope);
  if (filters.vendor.trim()) query.set("vendor", filters.vendor.trim());
  return `/transactions/${id}?${query.toString()}`;
}

export function reviewQueueParams(params: Partial<MoneyParams>, today: Date): TransactionListParams {
  return toListParams({ ...filtersFromParams(params), view: TRANSACTION_VIEW.REVIEW }, today);
}

export function isWholeReviewQueue(params: TransactionListParams): boolean {
  return Object.keys(params).length === 1;
}

/** Every filter is spelled out, so a link never inherits what the Money tab last showed. */
export function transactionsLink(filters: TransactionFilters): string {
  const query = new URLSearchParams({ segment: "transactions", ...filtersToParams(filters) });
  return `/money?${query.toString()}`;
}
