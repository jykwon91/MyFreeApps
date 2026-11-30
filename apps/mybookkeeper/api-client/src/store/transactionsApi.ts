import { UPLOAD_REQUEST_TIMEOUT_MS } from "@platform/core/constants/requestTimeouts";
import { baseApi } from "@platform/core/store/baseApi";
import { RECEIPTS_PENDING_TAG } from "../constants/receiptsPendingTag";
import { DRILL_DOWN_PAGE_SIZE, TRANSACTION_PAGE_SIZE } from "../constants/transactionPaging";
import type { BankCsvImportRequest } from "../types/transaction/BankCsvImportRequest";
import type { BulkApproveTransactionsResponse } from "../types/transaction/BulkApproveTransactionsResponse";
import type { BulkCapitalImprovementRequest } from "../types/transaction/BulkCapitalImprovementRequest";
import type { BulkCapitalImprovementResponse } from "../types/transaction/BulkCapitalImprovementResponse";
import type { BulkDeleteTransactionsResponse } from "../types/transaction/BulkDeleteTransactionsResponse";
import type { DuplicatePairsResponse } from "../types/transaction/DuplicatePairsResponse";
import type { ImportResult } from "../types/transaction/ImportResult";
import type { MergeDuplicatesRequest } from "../types/transaction/MergeDuplicatesRequest";
import type { MergeDuplicatesResponse } from "../types/transaction/MergeDuplicatesResponse";
import type { Transaction } from "../types/transaction/transaction";
import type { TransactionListPage } from "../types/transaction/TransactionListPage";
import type { TransactionListParams } from "../types/transaction/TransactionListParams";
import type { TransactionPageParams } from "../types/transaction/TransactionPageParams";
import type { TransactionPropertySplitRequest } from "../types/transaction/TransactionPropertySplitRequest";
import type { TransactionSelectionRef } from "../types/transaction/TransactionSelectionRef";
import type { TransactionReviewCount } from "../types/transaction/TransactionReviewCount";
import type { TransactionUpdateResult } from "../types/transaction/TransactionUpdateResult";
import { bankCsvImportParams } from "../utils/bankCsvImportParams";
import { pathWithQuery } from "../utils/pathWithQuery";
import { transactionListQuery } from "../utils/transactionListQuery";

export const transactionsApi = baseApi.enhanceEndpoints({
  addTagTypes: ["Summary", "Transaction", "SignedLease", "TaxReturn", "ClassificationRule"],
}).injectEndpoints({
  endpoints: (builder) => ({
    listTransactions: builder.query<Transaction[], TransactionListParams>({
      query: (params = {}) => ({ url: pathWithQuery("/transactions", transactionListQuery(params)) }),
      providesTags: (result) =>
        result
          ? [...result.map((t) => ({ type: "Transaction" as const, id: t.id })), { type: "Transaction", id: "LIST" }]
          : [{ type: "Transaction", id: "LIST" }],
    }),
    // The phone's list, a page at a time; each page carries how many rows the filters match, so the list can say so.
    listTransactionPages: builder.infiniteQuery<TransactionListPage, TransactionListParams, number>({
      infiniteQueryOptions: {
        initialPageParam: 0,
        getNextPageParam: (lastPage, _allPages, lastOffset) =>
          lastPage.has_more ? lastOffset + TRANSACTION_PAGE_SIZE : undefined,
      },
      query: ({ queryArg, pageParam }) => ({
        url: pathWithQuery(
          "/transactions/page",
          `${transactionListQuery({ ...queryArg, limit: TRANSACTION_PAGE_SIZE })}&offset=${pageParam}`,
        ),
      }),
      providesTags: (result) => [
        ...(result?.pages.flatMap((page) => page.items).map((t) => ({ type: "Transaction" as const, id: t.id })) ?? []),
        { type: "Transaction", id: "LIST" },
      ],
    }),
    // One page with the total the filters match, so the website can page through every row.
    getTransactionPage: builder.query<TransactionListPage, TransactionPageParams>({
      query: ({ offset, ...params }) => ({
        url: pathWithQuery("/transactions/page", `${transactionListQuery(params)}&offset=${offset}`),
      }),
      providesTags: (result) => [
        ...(result?.items.map((t) => ({ type: "Transaction" as const, id: t.id })) ?? []),
        { type: "Transaction", id: "LIST" },
      ],
    }),
    // The rows behind a dashboard or analysis figure, a page at a time, each page carrying the count and
    // amount total of every matching row, so the drill-down's headline never stops at what is loaded.
    listDrillDownPages: builder.infiniteQuery<TransactionListPage, TransactionListParams, number>({
      infiniteQueryOptions: {
        initialPageParam: 0,
        getNextPageParam: (lastPage, _allPages, lastOffset) =>
          lastPage.has_more ? lastOffset + DRILL_DOWN_PAGE_SIZE : undefined,
      },
      query: ({ queryArg, pageParam }) => ({
        url: pathWithQuery(
          "/transactions/page",
          `${transactionListQuery({ ...queryArg, limit: DRILL_DOWN_PAGE_SIZE })}&offset=${pageParam}`,
        ),
      }),
      providesTags: (result) => [
        ...(result?.pages.flatMap((page) => page.items).map((t) => ({ type: "Transaction" as const, id: t.id })) ?? []),
        { type: "Transaction", id: "LIST" },
      ],
    }),
    // Every row the filters match, as "select all" ticks rows on pages not loaded yet. Fetched only
    // when triggered (select all, or checking ticks), so it provides no tag: an edit would otherwise
    // refetch every matching id for as long as the lazy query stays subscribed.
    listTransactionSelection: builder.query<TransactionSelectionRef[], TransactionListParams>({
      query: (params) => ({ url: pathWithQuery("/transactions/selection", transactionListQuery(params)) }),
    }),
    // The categories the matching rows have: the choices of the table's Category filter.
    listTransactionCategories: builder.query<string[], TransactionListParams>({
      query: (params) => ({ url: pathWithQuery("/transactions/categories", transactionListQuery(params)) }),
      providesTags: [{ type: "Transaction", id: "LIST" }],
    }),
    getTransactionReviewCount: builder.query<TransactionReviewCount, void>({
      query: () => ({ url: "/transactions/review-count" }),
      providesTags: [{ type: "Transaction", id: "REVIEW_COUNT" }],
    }),
    getTransaction: builder.query<Transaction, string>({
      query: (id) => ({ url: `/transactions/${id}` }),
      providesTags: (_result, _err, id) => [{ type: "Transaction", id }],
    }),
    createTransaction: builder.mutation<Transaction, Partial<Transaction>>({
      query: (data) => ({ url: "/transactions", method: "POST", data }),
      invalidatesTags: ["Transaction", "Summary"],
    }),
    // A write that moves a Schedule E total marks unfiled tax returns out of date on the server,
    // so every such mutation refetches TaxReturn and the "Needs recompute" banner shows without a reload.
    updateTransaction: builder.mutation<TransactionUpdateResult, { id: string; data: Partial<Transaction> }>({
      query: ({ id, data }) => ({ url: `/transactions/${id}`, method: "PATCH", data }),
      // The pending rent receipts read amount, date, payer, method and vendor live from the payment, and
      // a category or property correction makes the server learn a classification rule.
      invalidatesTags: ["Transaction", "Summary", RECEIPTS_PENDING_TAG, "ClassificationRule", "TaxReturn"],
    }),
    // A split moves per-property and Schedule E totals, never the row's own category or vendor.
    setPropertySplit: builder.mutation<Transaction, { id: string; data: TransactionPropertySplitRequest }>({
      query: ({ id, data }) => ({ url: `/transactions/${id}/property-splits`, method: "PUT", data }),
      // The response is the whole row, so a screen already showing it flips to the new split without waiting for the refetch.
      async onQueryStarted({ id }, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(transactionsApi.util.updateQueryData("getTransaction", id, () => data));
        } catch {
          // The caller reports the failure, and the cache still holds the old row.
        }
      },
      invalidatesTags: ["Transaction", "Summary", "TaxReturn"],
    }),
    removePropertySplit: builder.mutation<Transaction, string>({
      query: (id) => ({ url: `/transactions/${id}/property-splits`, method: "DELETE" }),
      // The response is the whole row, so a screen already showing it flips to the new split without waiting for the refetch.
      async onQueryStarted(id, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(transactionsApi.util.updateQueryData("getTransaction", id, () => data));
        } catch {
          // The caller reports the failure, and the cache still holds the old row.
        }
      },
      invalidatesTags: ["Transaction", "Summary", "TaxReturn"],
    }),
    deleteTransaction: builder.mutation<void, string>({
      query: (id) => ({ url: `/transactions/${id}`, method: "DELETE" }),
      // Deleting a payment drops its pending rent receipt.
      invalidatesTags: ["Transaction", "Summary", RECEIPTS_PENDING_TAG, "TaxReturn"],
    }),
    importBankCsv: builder.mutation<ImportResult, BankCsvImportRequest>({
      query: ({ form, propertyId, accountId, transactionScope, spendingCategoryId }) => ({
        url: "/imports/bank-csv",
        method: "POST",
        data: form,
        timeout: UPLOAD_REQUEST_TIMEOUT_MS,
        params: bankCsvImportParams(propertyId, accountId, transactionScope, spendingCategoryId),
      }),
      // New rows change the list, the review count and every total built from them.
      invalidatesTags: ["Transaction", "Summary", "TaxReturn"],
    }),
    bulkApproveTransactions: builder.mutation<BulkApproveTransactionsResponse, string[]>({
      query: (ids) => ({ url: "/transactions/bulk-approve", method: "POST", data: { ids } }),
      invalidatesTags: ["Transaction", "Summary", "TaxReturn"],
    }),
    bulkSetCapitalImprovement: builder.mutation<BulkCapitalImprovementResponse, BulkCapitalImprovementRequest>({
      query: (data) => ({ url: "/transactions/bulk-capital-improvement", method: "POST", data }),
      invalidatesTags: ["Transaction", "Summary"],
    }),
    bulkDeleteTransactions: builder.mutation<BulkDeleteTransactionsResponse, string[]>({
      query: (ids) => ({ url: "/transactions/bulk-delete", method: "POST", data: { ids } }),
      // Deleting a payment drops its pending rent receipt.
      invalidatesTags: ["Transaction", "Summary", RECEIPTS_PENDING_TAG, "TaxReturn"],
    }),
    getDuplicates: builder.query<DuplicatePairsResponse, void>({
      query: () => ({ url: "/transactions/duplicates" }),
      providesTags: [{ type: "Transaction", id: "DUPLICATES" }],
    }),
    keepDuplicate: builder.mutation<{ kept: number; deleted: number }, { keep_id: string; delete_ids: string[] }>({
      query: (data) => ({ url: "/transactions/duplicates/keep", method: "POST", data }),
      // Deleting a payment drops its pending rent receipt.
      invalidatesTags: ["Transaction", "Summary", RECEIPTS_PENDING_TAG, "TaxReturn"],
    }),
    dismissDuplicate: builder.mutation<{ reviewed: number }, { transaction_ids: string[] }>({
      query: (data) => ({ url: "/transactions/duplicates/dismiss", method: "POST", data }),
      invalidatesTags: [{ type: "Transaction", id: "DUPLICATES" }],
    }),
    mergeDuplicates: builder.mutation<MergeDuplicatesResponse, MergeDuplicatesRequest>({
      query: (data) => ({ url: "/transactions/duplicates/merge", method: "POST", data }),
      // Deleting a payment drops its pending rent receipt.
      invalidatesTags: ["Transaction", "Summary", RECEIPTS_PENDING_TAG, "TaxReturn"],
    }),
  }),
});

export const {
  useListTransactionsQuery,
  useListTransactionPagesInfiniteQuery,
  useGetTransactionPageQuery,
  useListDrillDownPagesInfiniteQuery,
  useLazyListTransactionSelectionQuery,
  useListTransactionCategoriesQuery,
  useGetTransactionReviewCountQuery,
  useGetTransactionQuery,
  useCreateTransactionMutation,
  useUpdateTransactionMutation,
  useDeleteTransactionMutation,
  useSetPropertySplitMutation,
  useRemovePropertySplitMutation,
  useBulkApproveTransactionsMutation,
  useBulkDeleteTransactionsMutation,
  useBulkSetCapitalImprovementMutation,
  useGetDuplicatesQuery,
  useKeepDuplicateMutation,
  useDismissDuplicateMutation,
  useMergeDuplicatesMutation,
  useImportBankCsvMutation,
} = transactionsApi;
