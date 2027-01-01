import DuplicatesLink from "../duplicates/DuplicatesLink";
import { useDuplicateTransactionIds } from "../duplicates/useDuplicateTransactionIds";
import PagedListFooter from "../shell/PagedListFooter";
import { useListFinancialAccountsQuery } from "@mybookkeeper/api-client/store/financialAccountsApi";
import { financialAccountLabelMap } from "@mybookkeeper/api-client/utils/financialAccountLabelMap";
import { useGetPropertiesQuery } from "@mybookkeeper/api-client/store/propertiesApi";
import { useListTransactionPagesInfiniteQuery } from "@mybookkeeper/api-client/store/transactionsApi";
import { TRANSACTION_ACCOUNT_MESSAGES } from "@mybookkeeper/api-client/constants/transactionAccountMessages";
import { TRANSACTION_SCOPE_LABELS } from "@mybookkeeper/api-client/constants/transactionScopes";
import { TRANSACTION_STATUS_OPTIONS } from "@mybookkeeper/api-client/constants/transactionStatusOptions";
import { EmptyState, LoadingButton, OptionSheet, SearchField, SegmentedControl, StaleDataBanner, useRefresh, useTheme } from "@platform/mobile";
import { router } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { FlatList, type ListRenderItem, View } from "react-native";
import { BANK_IMPORT_MESSAGES as IMPORT_MESSAGES } from "../../constants/bankImport";
import { PICKER_LOAD_MESSAGES } from "../../constants/pickerLoad";
import { TRANSACTION_EXPORT_FORMATS, TRANSACTION_EXPORT_MESSAGES as EXPORT_MESSAGES } from "../../constants/transactionExport";
import { TRANSACTION_VIEW, TRANSACTION_VIEW_OPTIONS, TYPE_FILTER_SUMMARY, UNASSIGNED_PROPERTY } from "../../constants/transactionFilters";
import { TRANSACTION_LIST_MESSAGES } from "../../constants/transactionList";
import type { Transaction } from "@mybookkeeper/api-client/types/transaction/transaction";
import type { TransactionFilters } from "../../types/TransactionFilters";
import { pickerLoadError } from "../../lib/pickerLoadError";
import { useRefetchCount } from "../../lib/useRefetchCount";
import { useToday } from "../../lib/useToday";
import { useCanWrite } from "../workspace/useCanWrite";
import { categoryLabel, periodSummaryLabel, propertyLabel, rowAccountName, rowPropertyName, sortLabel, taxFilterLabel } from "./transactionDisplay";
import TransactionSelectionBar from "./TransactionSelectionBar";
import TransactionSelectToggle from "./TransactionSelectToggle";
import TransactionsEmptyList from "./TransactionsEmptyList";
import TransactionsSummaryLine from "./TransactionsSummaryLine";
import { isBulkApprovable } from "./bulkApprovable";
import TransactionFilterSheet from "./TransactionFilterSheet";
import { activeFilterCount, clearedFilters, isSorted, reviewLink, toListParams } from "./transactionFilters";
import TransactionRow from "./TransactionRow";
import { useBulkApprove } from "./useBulkApprove";
import { useBulkCapitalImprovement } from "./useBulkCapitalImprovement";
import { useBulkDeleteTransactions } from "./useBulkDeleteTransactions";
import { useShareTransactionExport } from "./useShareTransactionExport";
import { useTransactionSelection } from "./useTransactionSelection";
import { useVendorSearch } from "./useVendorSearch";
import TransactionsSkeleton, { TransactionSkeletonRow } from "./TransactionsSkeleton";

export default function TransactionsScreen({
  filters,
  onFiltersChange,
  onVendorChange,
}: {
  filters: TransactionFilters;
  onFiltersChange: (filters: TransactionFilters) => void;
  onVendorChange: (vendor: string) => void;
}) {
  const { spacing } = useTheme();
  const canWrite = useCanWrite();
  const today = useToday();
  const { search, changeSearch, clearSearch } = useVendorSearch(filters.vendor, onVendorChange);
  const [isFilterSheetOpen, setIsFilterSheetOpen] = useState(false);
  const [isExportSheetOpen, setIsExportSheetOpen] = useState(false);
  const [listThatFailedToLoadMore, setListThatFailedToLoadMore] = useState<string | null>(null);

  const bulk = useBulkApprove();
  const bulkCapital = useBulkCapitalImprovement();
  const bulkDelete = useBulkDeleteTransactions(settleSelection);

  const params = useMemo(() => toListParams(filters, today), [filters, today]);
  const {
    currentData,
    error,
    fetchNextPage,
    fulfilledTimeStamp,
    hasNextPage,
    isFetching,
    isFetchingNextPage,
    isLoading,
    refetch,
  } = useListTransactionPagesInfiniteQuery(params);
  const { data: loadedProperties, error: propertiesError, refetch: refetchProperties } = useGetPropertiesQuery();
  const properties = useMemo(() => loadedProperties ?? [], [loadedProperties]);
  const { data: loadedAccounts, error: accountsError, refetch: refetchAccounts } = useListFinancialAccountsQuery();
  const accounts = useMemo(() => loadedAccounts?.items ?? [], [loadedAccounts]);
  const accountNames = useMemo(() => (loadedAccounts ? financialAccountLabelMap(accounts) : null), [loadedAccounts, accounts]);
  const { exportTransactions, isExporting } = useShareTransactionExport(() => refetchProperties().unwrap());
  const listKey = JSON.stringify(params);
  const loadMoreFailed = listThatFailedToLoadMore === listKey;
  const { refresh, refreshControl } = useRefresh(async () => {
    setListThatFailedToLoadMore(null);
    await refetch();
  }, error);

  const propertyNames = useMemo(() => new Map(properties.map((property) => [property.id, property.name])), [properties]);
  const rows = useMemo(() => currentData?.pages.flatMap((page) => page.items) ?? [], [currentData]);
  // Every page counts every matching row; the latest one is the freshest count.
  const total = currentData?.pages.at(-1)?.total;
  const rowsVersion = useRefetchCount(listKey, currentData ? fulfilledTimeStamp : undefined, currentData?.pages.length ?? 0);
  // Loading the next page leaves the rows already shown as they are; any other fetch may change them.
  const isRefetching = isFetching && !isFetchingNextPage;
  const rowsStatus = useMemo(() => ({ isCurrent: !isRefetching, version: rowsVersion }), [isRefetching, rowsVersion]);
  const duplicateIds = useDuplicateTransactionIds();
  const selection = useTransactionSelection(rows, params, rowsStatus);
  const { cancel: cancelSelection, drop: dropSelected } = selection;

  const filterCount = activeFilterCount(filters);
  const isNarrowed = filterCount > 0 || filters.vendor.trim() !== "";
  const summary = [
    filters.propertyId === UNASSIGNED_PROPERTY ? "No property" : filters.propertyId ? propertyLabel(filters.propertyId, properties) : null,
    filters.accountId && accountNames ? (accountNames.get(filters.accountId) ?? TRANSACTION_ACCOUNT_MESSAGES.unknown) : null,
    filters.category ? categoryLabel(filters.category) : null,
    filters.type ? TYPE_FILTER_SUMMARY[filters.type] : null,
    periodSummaryLabel(filters),
    filters.status && filters.view !== TRANSACTION_VIEW.REVIEW ? TRANSACTION_STATUS_OPTIONS.find((option) => option.value === filters.status)?.label : null,
    filters.taxRelevant ? taxFilterLabel(filters.taxRelevant) : null,
    filters.scope ? TRANSACTION_SCOPE_LABELS[filters.scope] : null,
    isSorted(filters) && filters.view !== TRANSACTION_VIEW.REVIEW ? sortLabel(filters.sortBy, filters.sortDir) : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const selectedIds = selection.selectedRefs.map((ref) => ref.id);
  const approvableIds = selection.selectedRefs.filter(isBulkApprovable).map((ref) => ref.id);

  /** Done when nothing failed; otherwise only what went through is unticked, so everything else stays to try again. */
  function settleSelection(sentIds: readonly string[], failedIds: readonly string[]): void {
    if (failedIds.length === 0) {
      cancelSelection();
      return;
    }
    const failed = new Set(failedIds);
    dropSelected(sentIds.filter((id) => !failed.has(id)));
  }

  async function approveSelected(): Promise<void> {
    settleSelection(approvableIds, await bulk.approve(approvableIds));
  }

  async function markSelected(isMarking: boolean): Promise<void> {
    const run = isMarking ? bulkCapital.mark : bulkCapital.unmark;
    settleSelection(selectedIds, await run(selectedIds));
  }

  async function loadMore(): Promise<void> {
    const result = await fetchNextPage();
    setListThatFailedToLoadMore(result.isError ? listKey : null);
  }

  function clearNarrowing(): void {
    clearSearch();
    onFiltersChange(clearedFilters(filters));
  }

  // Stable while typing in the search box, so a keystroke doesn't redraw every row already on screen.
  const { isSelecting, isSelected, start, toggle } = selection;
  const view = filters.view;
  const openTransaction = useCallback(
    (transaction: Transaction) => {
      if (isSelecting) toggle(transaction);
      else router.push(view === TRANSACTION_VIEW.REVIEW ? reviewLink(transaction.id, filters) : `/transactions/${transaction.id}`);
    },
    [isSelecting, toggle, view, filters],
  );
  const renderTransaction = useCallback<ListRenderItem<Transaction>>(
    ({ item }) => (
      <TransactionRow
        isPossibleDuplicate={duplicateIds.has(item.id)}
        isSelected={isSelected(item.id)}
        onLongPress={canWrite ? start : undefined}
        onPress={openTransaction}
        accountName={rowAccountName(item, accountNames)}
        propertyName={rowPropertyName(item, (id) => propertyNames.get(id) ?? null)}
        transaction={item}
      />
    ),
    [isSelected, canWrite, start, openTransaction, propertyNames, accountNames, duplicateIds],
  );

  if (isLoading) return <TransactionsSkeleton />;
  if (rows.length === 0 && !isFetching && !error && !isNarrowed && filters.view === TRANSACTION_VIEW.ALL) {
    return (
      <EmptyState
        action={canWrite ? { label: "Take a photo", onPress: () => router.push("/camera") } : undefined}
        body={canWrite ? "Snap a receipt or invoice and I'll pull the transactions out for you." : "They'll show up here once someone adds a document."}
        heading="No transactions yet"
      />
    );
  }

  const emptyList = (
    <TransactionsEmptyList
      hasError={Boolean(error)}
      isLoadingFirst={!currentData && isFetching}
      isNarrowed={isNarrowed}
      onClear={clearNarrowing}
      onRetry={refresh}
    />
  );

  return (
    <View style={{ flex: 1 }}>
      <FlatList
        ListEmptyComponent={emptyList}
        ListFooterComponent={
          <PagedListFooter
            isLoadingMore={isFetchingNextPage}
            loadMoreFailed={loadMoreFailed}
            loadingLabel={TRANSACTION_LIST_MESSAGES.loadingMore}
            onRetry={loadMore}
            skeletonRow={<TransactionSkeletonRow />}
          />
        }
        ListHeaderComponent={
          <View style={{ gap: spacing.md, padding: spacing.lg }}>
            <StaleDataBanner isShown={Boolean(error && rows.length > 0 && !loadMoreFailed)} />
            <DuplicatesLink />
            <SearchField
              accessibilityLabel="Search transactions by vendor"
              onChangeText={changeSearch}
              onClear={() => changeSearch("")}
              placeholder="Search by vendor"
              value={search}
            />
            <SegmentedControl
              accessibilityLabel="Which transactions to show"
              onChange={(view) => onFiltersChange({ ...filters, view })}
              segments={TRANSACTION_VIEW_OPTIONS}
              value={filters.view}
            />
            {canWrite && !selection.isSelecting ? (
              <View style={{ flexDirection: "row", gap: spacing.sm }}>
                <LoadingButton accessibilityLabel="Add a transaction by hand" onPress={() => router.push("/transactions/new")} style={{ flex: 1 }}>
                  Add transaction
                </LoadingButton>
                <LoadingButton accessibilityLabel={IMPORT_MESSAGES.importEntry} onPress={() => router.push("/transactions/import")} style={{ flex: 1 }} variant="secondary">
                  {IMPORT_MESSAGES.importButton}
                </LoadingButton>
              </View>
            ) : null}
            <View style={{ flexDirection: "row", gap: spacing.sm }}>
              <LoadingButton
                accessibilityLabel={filterCount > 0 ? `Filters, ${filterCount} on` : "Filters"}
                onPress={() => setIsFilterSheetOpen(true)}
                style={{ flex: 1 }}
                variant="secondary"
              >
                {filterCount > 0 ? `Filters (${filterCount})` : "Filters"}
              </LoadingButton>
              <LoadingButton
                accessibilityLabel="Export the transactions shown"
                isLoading={isExporting}
                loadingText={EXPORT_MESSAGES.exporting}
                onPress={() => setIsExportSheetOpen(true)}
                style={{ flex: 1 }}
                variant="secondary"
              >
                {EXPORT_MESSAGES.export}
              </LoadingButton>
              {canWrite && rows.length > 0 ? (
                <TransactionSelectToggle
                  isAllSelected={selection.isAllSelected}
                  isSelecting={selection.isSelecting}
                  isSelectingAll={selection.isSelectingAll}
                  onSelectAll={() => void selection.selectAll()}
                  onStart={() => selection.start()}
                />
              ) : null}
            </View>
            {summary || total !== undefined ? <TransactionsSummaryLine onClear={clearNarrowing} summary={summary} total={total} /> : null}
          </View>
        }
        data={rows}
        extraData={selection.ticks}
        keyExtractor={(transaction) => transaction.id}
        keyboardShouldPersistTaps="handled"
        onEndReached={() => {
          if (hasNextPage && !isFetchingNextPage && !loadMoreFailed) void loadMore();
        }}
        onEndReachedThreshold={0.5}
        refreshControl={refreshControl}
        renderItem={renderTransaction}
        testID="transactions-list"
      />
      {selection.isSelecting ? (
        <TransactionSelectionBar
          approvableCount={approvableIds.length}
          isApproving={bulk.isApproving}
          isChecking={selection.isChecking}
          isDeleting={bulkDelete.isDeleting}
          isMarking={bulkCapital.isMarking}
          isUnmarking={bulkCapital.isUnmarking}
          onApprove={approveSelected}
          onMarkCapital={() => markSelected(true)}
          onUnmarkCapital={() => markSelected(false)}
          onDelete={() => bulkDelete.askToDelete(selectedIds)}
          onCancel={selection.cancel}
          selectedCount={selectedIds.length}
        />
      ) : null}
      <OptionSheet
        description={EXPORT_MESSAGES.description}
        isOpen={isExportSheetOpen}
        onClose={() => setIsExportSheetOpen(false)}
        onSelect={(format) => {
          setIsExportSheetOpen(false);
          void exportTransactions(format, params);
        }}
        options={TRANSACTION_EXPORT_FORMATS}
        title={EXPORT_MESSAGES.title}
        value={null}
      />
      {isFilterSheetOpen ? (
        <TransactionFilterSheet
          accounts={accounts}
          accountsLoadError={pickerLoadError({ hasLoaded: loadedAccounts !== undefined, error: accountsError, refetch: refetchAccounts }, PICKER_LOAD_MESSAGES.accountsFailed)}
          filters={filters}
          onApply={(next) => {
            setIsFilterSheetOpen(false);
            onFiltersChange(next);
          }}
          onClose={() => setIsFilterSheetOpen(false)}
          properties={properties}
          propertiesLoadError={pickerLoadError({ hasLoaded: loadedProperties !== undefined, error: propertiesError, refetch: refetchProperties }, PICKER_LOAD_MESSAGES.propertiesFailed)}
          today={today}
        />
      ) : null}
    </View>
  );
}
