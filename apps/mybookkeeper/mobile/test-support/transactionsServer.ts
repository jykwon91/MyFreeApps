import { MAX_BULK_TRANSACTION_IDS } from "@mybookkeeper/api-client/constants/transactionBulk";
import { EXPENSE_CATEGORY_SET, REVENUE_CATEGORY_SET } from "@mybookkeeper/api-client/constants/summaryCategorySets";
import { amountToCents } from "@mybookkeeper/api-client/utils/amountToCents";
import api from "@platform/core/lib/api";
import type { LoanPayee } from "@mybookkeeper/api-client/types/loan-payee/loan-payee";
import type { InsurancePremiumComparison } from "@mybookkeeper/api-client/types/insurance/insurance-premium-comparison";
import type { SpendingCategory } from "@mybookkeeper/api-client/types/spending-category/SpendingCategory";
import type { FinancialAccount } from "@mybookkeeper/api-client/types/financial-account/financial-account";
import type { Property } from "@mybookkeeper/api-client/types/property/property";
import type { SummaryResponse } from "@mybookkeeper/api-client/types/summary/summary";
import type { DuplicatePair } from "@mybookkeeper/api-client/types/transaction/DuplicatePair";
import type { ImportResult } from "@mybookkeeper/api-client/types/transaction/ImportResult";
import type { Transaction } from "@mybookkeeper/api-client/types/transaction/transaction";
import type { TransactionListParams } from "@mybookkeeper/api-client/types/transaction/TransactionListParams";
import type { UtilityPlanRateComparison } from "@mybookkeeper/api-client/types/utility/utility-plan-rate-comparison";
import type { UtilityPlanRenewalAlert } from "@mybookkeeper/api-client/types/utility/utility-plan-renewal-alert";
import type { VendorSummary } from "@mybookkeeper/api-client/types/vendor/vendor-summary";
import type { AxiosAdapter, AxiosRequestConfig } from "axios";
import { isFiledForApproval, toSelectionRef } from "@mybookkeeper/api-client/utils/transactionSelectionRef";
import { inListOrder } from "./transactionListOrder";
import { withTransactionListQuery } from "./withTransactionListQuery";
import { answerDocumentList } from "./documentPages";

export function aTransaction(overrides: Partial<Transaction> = {}): Transaction {
  return {
    id: "t1",
    property_id: "p1",
    property_splits: [],
    transaction_date: "2026-03-14",
    tax_year: 2026,
    vendor: "Home Depot",
    vendor_id: null,
    description: "Lumber",
    amount: "84.20",
    transaction_type: "expense",
    category: "maintenance",
    status: "approved",
    channel: null,
    payment_method: null,
    tax_relevant: false,
    is_capital_improvement: false,
    schedule_e_line: null,
    address: null,
    review_reason: null,
    source_document_id: null,
    source_file_name: null,
    transaction_scope: "rental",
    spending_category_id: null,
    account_id: null,
    transfer_to_account_id: null,
    payer_name: null,
    ...overrides,
  } as Transaction;
}

export function aProperty(overrides: Partial<Property> = {}): Property {
  return { id: "p1", name: "Oak Street", address: null, is_active: true, ...overrides } as Property;
}

export function aSavedVendor(overrides: Partial<VendorSummary> = {}): VendorSummary {
  return { id: "v1", name: "Ace Plumbing", category: "plumber", phone: null, hourly_rate: null, preferred: false, ...overrides } as VendorSummary;
}

export interface FakeTransactionServer {
  transactions: Transaction[];
  properties: Property[];
  /** The financial accounts a transaction can be filed under; none until a test adds some. */
  accounts: FinancialAccount[];
  /** The status every financial-accounts read fails with, while set. */
  failAccountsWith: number | null;
  /** Refuses every personal-transfer mark or un-mark with this status and reason while set. */
  personalTransferRefusal: { status: number; detail: string } | null;
  /** The saved vendors a transaction can be linked to. */
  vendors: VendorSummary[];
  /** The personal spending categories a personal transaction can be filed under. */
  spendingCategories: SpendingCategory[];
  /** The status every spending-category read fails with, while set. */
  failSpendingCategoriesWith: number | null;
  role: string;
  offline: boolean;
  /** What the payee's mortgage-or-loan tag reads as; a tag or untag changes it. Nothing can be tagged until a test says so. */
  loanPayee: LoanPayee;
  /** The status every loan-payee request (read, tag, untag) fails with, while set. */
  failLoanPayeeWith: number | null;
  /** The status every transaction write fails with, while set. */
  failWritesWith: number | null;
  /** Lets this many bulk-delete requests through, then fails the rest with a 500, while set. */
  bulkDeletesBeforeFailing: number | null;
  /** Lets this many bulk-approve requests through, then fails the rest with a 500, while set. */
  bulkApprovesBeforeFailing: number | null;
  /** Lets this many bulk capital-improvement requests through, then fails the rest with a 500, while set. */
  bulkCapitalBeforeFailing: number | null;
  /** Fails list requests at or past this offset, while set. */
  failListFromOffset: number | null;
  /** The status every "select all" request (GET /transactions/selection) fails with, while set. */
  failSelectionWith: number | null;
  /** The status every Category filter request (GET /transactions/categories) fails with, while set. */
  failCategoriesWith: number | null;
  retroactiveCount: number;
  summary: Partial<SummaryResponse>;
  summaryYears: number[];
  documents: { id: string; status: string }[];
  /** Rent receipts waiting to send. Only the count is served. */
  pendingReceipts: number;
  pendingPayments: number;
  /** Fails summary requests while set. */
  failSummary: boolean;
  /** The status every property read fails with, while set. */
  failPropertiesWith: number | null;
  /** The status every saved-vendor read fails with, while set. */
  failVendorsWith: number | null;
  renewalAlerts: UtilityPlanRenewalAlert;
  rateComparison: UtilityPlanRateComparison;
  premiumComparison: InsurancePremiumComparison;
  /** What the duplicates list serves. Resolving one takes it off. */
  duplicates: DuplicatePair[];
  /** Drops the answer to the next duplicate write while set: after the change was saved, or before it was. */
  duplicateAnswerLost: "afterSaving" | "beforeSaving" | null;
  /** Refuses every duplicate write with a 409 carrying this reason while set, as the server does for rows linked to different tenants. */
  duplicateConflict: string | null;
  /** What a bank statement import answers with. Its preview rows land in the list, approved, as the backend saves them. */
  bankImportResult: ImportResult;
  /** Fails bank statement imports while set: with a status, or with no answer at all. */
  bankImportFailure: { status: number } | "offline" | null;
  requests: AxiosRequestConfig[];
}

const REVIEWABLE = ["pending", "needs_review", "unverified"];

/** What a real summary always carries, so a test only spells out what it's about. */
const EMPTY_SUMMARY: SummaryResponse = {
  revenue: 0,
  expenses: 0,
  profit: 0,
  by_category: {},
  by_property: [],
  by_month: [],
  by_month_expense: [],
  by_month_revenue: [],
  by_property_month: [],
};

export function noRenewalAlerts(): UtilityPlanRenewalAlert {
  return { window_days: 45, expired: [], expiring_soon: [], total_needing_attention: 0 };
}

export function noRateComparison(): UtilityPlanRateComparison {
  return { material_gap_pct: 10, above_market: [], not_compared: [], total_above_market: 0, has_stale_benchmark: false };
}

export function noPremiumComparison(): InsurancePremiumComparison {
  return {
    material_gap_pct: 15,
    benchmark: null,
    above_market: [],
    not_compared: [],
    total_above_market: 0,
    total_considered: 0,
    has_stale_benchmark: false,
  };
}

/** Answers the app's own requests, so a screen test runs through the real API client. */
export function startTransactionServer(transactions: Transaction[], properties: Property[] = [aProperty()]): FakeTransactionServer {
  const server: FakeTransactionServer = {
    transactions,
    properties,
    accounts: [],
    failAccountsWith: null,
    personalTransferRefusal: null,
    vendors: [],
    spendingCategories: [],
    failSpendingCategoriesWith: null,
    role: "owner",
    offline: false,
    loanPayee: { payee: "Home Depot", kind: null, can_tag: false },
    failLoanPayeeWith: null,
    failWritesWith: null,
    bulkDeletesBeforeFailing: null,
    bulkApprovesBeforeFailing: null,
    bulkCapitalBeforeFailing: null,
    failListFromOffset: null,
    failSelectionWith: null,
    failCategoriesWith: null,
    retroactiveCount: 0,
    summary: { revenue: 0, expenses: 0, profit: 0, by_property: [] },
    summaryYears: [2026],
    documents: [],
    pendingReceipts: 0,
    pendingPayments: 0,
    failSummary: false,
    failPropertiesWith: null,
    failVendorsWith: null,
    renewalAlerts: noRenewalAlerts(),
    rateComparison: noRateComparison(),
    premiumComparison: noPremiumComparison(),
    duplicates: [],
    duplicateAnswerLost: null,
    duplicateConflict: null,
    bankImportResult: {
      imported: 2,
      skipped_duplicates: 1,
      unreadable_rows: 0,
      format_detected: "chase",
      preview: [
        { date: "2026-03-02", vendor: "Shell", amount: "40.00", transaction_type: "expense", category: "maintenance" },
        { date: "2026-03-03", vendor: "Tenant rent", amount: "1200.00", transaction_type: "income", category: "rental_revenue" },
      ],
    },
    bankImportFailure: null,
    requests: [],
  };
  const adapter: AxiosAdapter = (request) => {
    const config = withTransactionListQuery(request);
    const respond = (data: unknown, status = 200) => {
      const response = { data, status, statusText: "", headers: {}, config };
      if (status < 400) return Promise.resolve(response);
      return Promise.reject(Object.assign(new Error(String(status)), { config, response, isAxiosError: true }));
    };
    if (config.url === "/organizations") return respond([{ id: "w1", name: "Mine", org_role: server.role }]);
    server.requests.push(config);
    if (server.offline) return Promise.reject(Object.assign(new Error("Network Error"), { config }));
    if (config.url === "/financial-accounts") {
      return server.failAccountsWith === null ? respond({ items: server.accounts, totals: [] }) : respond({ detail: "nope" }, server.failAccountsWith);
    }
    if (config.url === "/properties") return server.failPropertiesWith === null ? respond(server.properties) : respond({ detail: "nope" }, server.failPropertiesWith);
    if (config.url === "/spending-categories") {
      if (server.failSpendingCategoriesWith !== null) return respond({ detail: "nope" }, server.failSpendingCategoriesWith);
      return respond({ items: server.spendingCategories.filter((row) => row.archived_at === null) });
    }
    if (server.failVendorsWith !== null && config.url?.startsWith("/vendors")) return respond({ detail: "nope" }, server.failVendorsWith);
    if (config.url === "/vendors") {
      const { limit = 25, offset = 0 } = (config.params ?? {}) as { limit?: number; offset?: number };
      return respond({ items: server.vendors.slice(offset, offset + limit), total: server.vendors.length, has_more: offset + limit < server.vendors.length });
    }
    if (config.url?.startsWith("/vendors/")) {
      const vendor = server.vendors.find((row) => row.id === config.url?.split("/")[2]);
      return vendor ? respond(vendor) : respond({ detail: "Vendor not found" }, 404);
    }
    const listedDocuments = answerDocumentList(config.url, server.documents);
    if (listedDocuments !== undefined) return respond(listedDocuments);
    if (config.url === "/summary/years") return respond(server.summaryYears);
    if (config.url === "/transactions/attribution-review-queue") {
      return respond({ items: [], pending_count: server.pendingPayments });
    }
    if (config.url === "/rent-receipts/pending") {
      return respond({ items: [], total: server.pendingReceipts, has_more: false, pending_count: server.pendingReceipts, gmail_state: "ready" });
    }
    if (config.url?.startsWith("/summary")) {
      return server.failSummary ? respond({ detail: "nope" }, 500) : respond({ ...EMPTY_SUMMARY, ...server.summary });
    }
    if (config.url === "/utility-plans/renewal-alerts") return respond(server.renewalAlerts);
    if (config.url === "/utility-plans/rate-comparison") return respond(server.rateComparison);
    if (config.url === "/insurance-policies/premium-comparison") return respond(server.premiumComparison);
    if (config.url === "/transactions/review-count") {
      return respond({ count: server.transactions.filter((row) => REVIEWABLE.includes(row.status)).length });
    }
    if (config.url === "/transactions" && config.method === "post") {
      if (server.failWritesWith !== null) return respond({ detail: "nope" }, server.failWritesWith);
      const created = aTransaction({ id: `new${server.transactions.length}`, ...(JSON.parse(String(config.data)) as Partial<Transaction>) });
      server.transactions.unshift(created);
      return respond(created, 201);
    }
    if (config.url === "/imports/bank-csv") {
      const failure = server.bankImportFailure;
      if (failure === "offline") return Promise.reject(Object.assign(new Error("Network Error"), { config }));
      if (failure) return respond({ detail: "A developer's message" }, failure.status);
      server.bankImportResult.preview.forEach((row, index) => {
        server.transactions.unshift(
          aTransaction({ id: `imp${server.transactions.length}-${index}`, vendor: row.vendor, transaction_date: row.date, amount: row.amount, transaction_type: row.transaction_type, status: "approved", property_id: null } as Partial<Transaction>),
        );
      });
      return respond(server.bankImportResult, 200);
    }
    if (config.url === "/transactions/duplicates") return respond({ pairs: server.duplicates, total: server.duplicates.length });
    if (config.url?.startsWith("/transactions/duplicates/")) {
      if (server.failWritesWith !== null) return respond({ detail: "nope" }, server.failWritesWith);
      if (server.duplicateConflict !== null) return respond({ detail: server.duplicateConflict }, 409);
      const lost = () => Promise.reject(Object.assign(new Error("Network Error"), { config }));
      if (server.duplicateAnswerLost === "beforeSaving") return lost();
      const body = JSON.parse(String(config.data)) as { transaction_ids?: string[]; delete_ids?: string[]; transaction_a_id?: string; transaction_b_id?: string };
      const gone = [...(body.transaction_ids ?? []), ...(body.delete_ids ?? []), ...(body.transaction_a_id ? [body.transaction_a_id, body.transaction_b_id] : [])];
      server.duplicates = server.duplicates.filter((pair) => !gone.includes(pair.transaction_a.id) && !gone.includes(pair.transaction_b.id));
      if (server.duplicateAnswerLost === "afterSaving") return lost();
      if (config.url.endsWith("/keep")) return respond({ kept: 1, deleted: body.delete_ids?.length ?? 0 });
      if (config.url.endsWith("/merge")) return respond({ merged: true, surviving_id: "s1" });
      return respond({ reviewed: body.transaction_ids?.length ?? 0 });
    }
    if (config.url === "/transactions/bulk-approve") {
      if (server.failWritesWith !== null) return respond({ detail: "nope" }, server.failWritesWith);
      const { ids } = JSON.parse(String(config.data)) as { ids: string[] };
      if (server.bulkApprovesBeforeFailing !== null) {
        if (server.bulkApprovesBeforeFailing <= 0) return respond({ detail: "nope" }, 500);
        server.bulkApprovesBeforeFailing -= 1;
      }
      const approvable = server.transactions.filter((row) => ids.includes(row.id) && REVIEWABLE.includes(row.status) && isFiledForApproval(toSelectionRef(row)));
      // Rows are replaced, not edited: the store freezes what it was served.
      server.transactions = server.transactions.map((row) => (approvable.includes(row) ? { ...row, status: "approved" } : row));
      return respond({ approved: approvable.length, skipped: ids.length - approvable.length });
    }
    if (config.url === "/transactions/bulk-capital-improvement") {
      if (server.role === "viewer") return respond({ detail: "Viewers have read-only access" }, 403);
      if (server.failWritesWith !== null) return respond({ detail: "nope" }, server.failWritesWith);
      const body = JSON.parse(String(config.data)) as { ids: string[]; is_capital_improvement: boolean };
      if (body.ids.length < 1 || body.ids.length > MAX_BULK_TRANSACTION_IDS) return respond({ detail: [{ msg: "ids: invalid length" }] }, 422);
      if (server.bulkCapitalBeforeFailing !== null) {
        if (server.bulkCapitalBeforeFailing <= 0) return respond({ detail: "nope" }, 500);
        server.bulkCapitalBeforeFailing -= 1;
      }
      // Only expenses can be marked; income and unknown ids are skipped. Rows are replaced, not edited: the store freezes what it was served.
      const isMarked = (row: Transaction) => body.ids.includes(row.id) && row.transaction_type === "expense";
      const updated = server.transactions.filter(isMarked).length;
      server.transactions = server.transactions.map((row) => (isMarked(row) ? { ...row, is_capital_improvement: body.is_capital_improvement } : row));
      return respond({ updated, skipped: new Set(body.ids).size - updated });
    }
    if (config.url === "/transactions/bulk-delete") {
      if (server.role === "viewer") return respond({ detail: "Viewers have read-only access" }, 403);
      if (server.failWritesWith !== null) return respond({ detail: "nope" }, server.failWritesWith);
      const { ids } = JSON.parse(String(config.data)) as { ids: string[] };
      // The backend's request schema: 1 to MAX_BULK_TRANSACTION_IDS ids.
      if (ids.length < 1 || ids.length > MAX_BULK_TRANSACTION_IDS) return respond({ detail: [{ msg: "ids: invalid length" }] }, 422);
      if (server.bulkDeletesBeforeFailing !== null) {
        if (server.bulkDeletesBeforeFailing <= 0) return respond({ detail: "nope" }, 500);
        server.bulkDeletesBeforeFailing -= 1;
      }
      const before = server.transactions.length;
      server.transactions = server.transactions.filter((row) => !ids.includes(row.id));
      const deleted = before - server.transactions.length;
      return respond({ deleted, skipped: new Set(ids).size - deleted });
    }
    const listParams = (config.params ?? {}) as Record<string, string | number | boolean | string[] | undefined>;
    const anyOf = (key: string, value: string | null) => {
      const allowed = listParams[key];
      return !Array.isArray(allowed) || allowed.length === 0 || (value !== null && allowed.includes(value));
    };
    const summaryKind = { revenue: REVENUE_CATEGORY_SET, expenses: EXPENSE_CATEGORY_SET }[String(listParams.summary_kind)];
    const matching = () =>
      server.transactions.filter(
        (row) =>
          (!listParams.to_review || REVIEWABLE.includes(row.status)) &&
          (!summaryKind || summaryKind.has(row.category)) &&
          (!listParams.category || row.category === listParams.category) &&
          (!listParams.property_id || row.property_id === listParams.property_id) &&
          (!listParams.unassigned || row.property_id === null) &&
          anyOf("categories", row.category) &&
          anyOf("property_ids", row.property_id) &&
          (!listParams.account_id || row.account_id === listParams.account_id || row.transfer_to_account_id === listParams.account_id) &&
          (!listParams.status || row.status === listParams.status) &&
          (!listParams.rental_finance || row.transaction_scope !== "personal") &&
          (!listParams.transaction_scope || row.transaction_scope === listParams.transaction_scope) &&
          (!listParams.start_date || row.transaction_date >= String(listParams.start_date)) &&
          (!listParams.end_date || row.transaction_date <= String(listParams.end_date)) &&
          (!listParams.vendor || (row.vendor ?? "").toLowerCase().includes(String(listParams.vendor).toLowerCase())) &&
          (listParams.tax_relevant === undefined || Boolean(row.tax_relevant) === listParams.tax_relevant),
      );
    if (config.url === "/transactions/selection") {
      if (server.failSelectionWith !== null) return respond({ detail: "nope" }, server.failSelectionWith);
      return respond(matching().map(toSelectionRef));
    }
    if (config.url === "/transactions/categories") {
      if (server.failCategoriesWith !== null) return respond({ detail: "nope" }, server.failCategoriesWith);
      return respond([...new Set(matching().map((row) => row.category))].sort());
    }
    if (config.url === "/transactions/page") {
      const offset = Number(listParams.offset ?? 0);
      if (server.failListFromOffset !== null && offset >= server.failListFromOffset) return respond({ detail: "nope" }, 500);
      const matches = inListOrder(matching(), config.params as TransactionListParams | undefined);
      const items = matches.slice(offset, offset + Number(listParams.limit ?? 50));
      const cents = matches.reduce((sum, row) => sum + amountToCents(row.amount), 0);
      return respond({ items, total: matches.length, has_more: offset + items.length < matches.length, amount_total: (cents / 100).toFixed(2) });
    }
    if (config.url === "/transactions") {
      const offset = Number(listParams.offset ?? 0);
      if (server.failListFromOffset !== null && offset >= server.failListFromOffset) return respond({ detail: "nope" }, 500);
      const matches = matching();
      return respond(inListOrder(matches, config.params as TransactionListParams | undefined).slice(offset, offset + Number(listParams.limit ?? 1000)));
    }
    if (config.url?.endsWith("/loan-payee")) {
      if (server.failLoanPayeeWith !== null) return respond({ detail: "nope" }, server.failLoanPayeeWith);
      if (config.method === "put") server.loanPayee = { ...server.loanPayee, kind: (JSON.parse(String(config.data)) as { kind: LoanPayee["kind"] }).kind };
      if (config.method === "delete") server.loanPayee = { ...server.loanPayee, kind: null };
      return respond(server.loanPayee);
    }
    const id = config.url?.split("/")[2];
    const index = server.transactions.findIndex((row) => row.id === id);
    if (config.method !== "get" && server.failWritesWith !== null) return respond({ detail: "nope" }, server.failWritesWith);
    if (index === -1) return respond({ detail: "Transaction not found" }, 404);
    if (config.url?.includes("/personal-transfer")) return answerPersonalTransfer(server, index, config, respond);
    if (config.url?.endsWith("/property-splits")) return answerPropertySplit(server, index, config, respond);
    if (config.method === "delete") {
      server.transactions.splice(index, 1);
      return respond(null, 204);
    }
    if (config.method === "patch") {
      const changes = JSON.parse(String(config.data)) as Partial<Transaction>;
      server.transactions[index] = { ...server.transactions[index], ...changes } as Transaction;
      return respond({ ...server.transactions[index], retroactive_count: server.retroactiveCount });
    }
    return respond(server.transactions[index]);
  };
  api.defaults.adapter = adapter;
  return server;
}

/** The server's rules for a split: a viewer can't write one, and the shares have to add up to the amount. Rows are replaced, not edited: the store freezes what it was served. */
function answerPropertySplit(
  server: FakeTransactionServer,
  index: number,
  config: AxiosRequestConfig,
  respond: (data: unknown, status?: number) => ReturnType<AxiosAdapter>,
): ReturnType<AxiosAdapter> {
  if (server.role === "viewer") return respond({ detail: "Viewers have read-only access" }, 403);
  const row = server.transactions[index];
  if (config.method === "delete") {
    server.transactions[index] = { ...row, property_splits: [] } as Transaction;
    return respond(server.transactions[index]);
  }
  const { shares = [] } = JSON.parse(String(config.data)) as { shares?: { property_id: string; amount: string }[] };
  const total = shares.reduce((sum, share) => sum + amountToCents(share.amount), 0);
  if (shares.length < 2 || total !== amountToCents(row.amount)) return respond({ detail: "The shares must add up to the transaction amount." }, 422);
  server.transactions[index] = { ...row, property_id: null, property_splits: shares } as Transaction;
  return respond(server.transactions[index]);
}

export const lastPatch = (server: FakeTransactionServer): Partial<Transaction> => {
  const patch = server.requests.filter((request) => request.method === "patch").at(-1);
  return JSON.parse(String(patch?.data)) as Partial<Transaction>;
};

/** Marking sets the status; putting it back restores the one it had, which this fake always reads as approved. Rows are replaced, not edited: the store freezes what it was served. */
function answerPersonalTransfer(
  server: FakeTransactionServer,
  index: number,
  config: AxiosRequestConfig,
  respond: (data: unknown, status?: number) => ReturnType<AxiosAdapter>,
): ReturnType<AxiosAdapter> {
  if (server.personalTransferRefusal) return respond({ detail: server.personalTransferRefusal.detail }, server.personalTransferRefusal.status);
  const row = server.transactions[index];
  const isMark = config.method === "put";
  server.transactions[index] = { ...row, status: isMark ? "personal_transfer" : "approved" } as Transaction;
  if (isMark) return respond({ transaction_id: row.id, remembered_sender: null, also_cleared: 0 });
  return respond({ transaction_id: row.id, status: "approved", back_in_review: false, forgotten_senders: 0 });
}
