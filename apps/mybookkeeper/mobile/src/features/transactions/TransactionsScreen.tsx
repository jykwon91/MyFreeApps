import DuplicatesLink from "../duplicates/DuplicatesLink";
import { useDuplicateTransactionIds } from "../duplicates/useDuplicateTransactionIds";
import PagedListFooter from "../shell/PagedListFooter";
import { useGetPropertiesQuery } from "@mybookkeeper/api-client/store/propertiesApi";
import { useListTransactionPagesInfiniteQuery } from "@mybookkeeper/api-client/store/transactionsApi";
import { TRANSACTION_STATUS_OPTIONS } from "@mybookkeeper/api-client/constants/transactionStatusOptions";
import { ClampedText, EmptyState, LoadingButton, OptionSheet, SearchField, SegmentedControl, StaleDataBanner, useRefresh, useTheme } from "@platform/mobile";
import { router } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { FlatList, type ListRenderItem, View } from "react-native";
import { BANK_IMPORT_MESSAGES as IMPORT_MESSAGES } from "../../constants/bankImport";
import { PICKER_LOAD_MESSAGES } from "../../constants/pickerLoad";
import { TRANSACTION_EXPORT_FORMATS, TRANSACTION_EXPORT_MESSAGES as EXPORT_MESSAGES } from "../../constants/transactionExport";
import { TRANSACTION_PERIOD, TRANSACTION_PERIOD_OPTIONS, TRANSACTION_VIEW, TRANSACTION_VIEW_OPTIONS, TYPE_FILTER_SUMMARY, UNASSIGNED_PROPERTY } from "../../constants/transactionFilters";
import { TRANSACTION_SELECTION_MESSAGES as SELECTION_MESSAGES } from "../../constants/transactionSelection";
import { TRANSACTION_LIST_MESSAGES, transactionCountLabel } from "../../constants/transactionList";
import type { Transaction } from "@mybookkeeper/api-client/types/transaction/transaction";
import type { TransactionFilters } from "../../types/TransactionFilters";
import { monthName } from "../../lib/localDate";
import { pickerLoadError } from "../../lib/pickerLoadError";
import { useRefetchCount } from "../../lib/useRefetchCount";
import { useToday } from "../../lib/useToday";
import { useCanWrite } from "../workspace/useCanWrite";
import { categoryLabel, customRangeLabel, propertyLabel, rowPropertyName, sortLabel, taxFilterLabel } from "./transactionDisplay";
import TransactionSelectionBar from "./TransactionSelectionBar";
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
  const { colors, spacing, fontSize } = useTheme();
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
    filters.category ? categoryLabel(filters.category) : null,
    filters.type ? TYPE_FILTER_SUMMARY[filters.type] : null,
    filters.view === TRANSACTION_VIEW.REVIEW
      ? null
      : filters.month
        ? monthName(filters.month, "long")
        : filters.period === TRANSACTION_PERIOD.CUSTOM && filters.startDate && filters.endDate
          ? customRangeLabel(filters.startDate, filters.endDate)
          : filters.period !== TRANSACTION_PERIOD.ALL
            ? TRANSACTION_PERIOD_OPTIONS.find((option) => option.value === filters.period)?.label
            : null,
    filters.status && filters.view !== TRANSACTION_VIEW.REVIEW ? TRANSACTION_STATUS_OPTIONS.find((option) => option.value === filters.status)?.label : null,
    filters.taxRelevant ? taxFilterLabel(filters.taxRelevant) : null,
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
        propertyName={rowPropertyName(item, (id) => propertyNames.get(id) ?? null)}
        transaction={item}
      />
    ),
    [isSelected, canWrite, start, openTransaction, propertyNames, duplicateIds],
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

  const emptyList = !currentData && isFetching ? (
    <TransactionsSkeleton />
  ) : error ? (
    <EmptyState
      action={{ label: "Try again", onPress: refresh }}
      body="Want me to try again?"
      heading="I couldn't load your transactions."
    />
  ) : isNarrowed ? (
    <EmptyState
      action={{ label: "Clear filters", onPress: clearNarrowing }}
      body="Try a different search or clear the filters."
      heading="Nothing matches that"
    />
  ) : (
    <EmptyState body="Nothing is waiting for your review." heading="You're all caught up" />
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
                selection.isSelecting ? (
                  <LoadingButton
                    accessibilityLabel={SELECTION_MESSAGES.selectAllLabel}
                    disabled={selection.isAllSelected}
                    isLoading={selection.isSelectingAll}
                    loadingText={SELECTION_MESSAGES.selectingAll}
                    onPress={() => void selection.selectAll()}
                    style={{ flex: 1 }}
                    variant="secondary"
                  >
                    {SELECTION_MESSAGES.selectAll}
                  </LoadingButton>
                ) : (
                  <LoadingButton accessibilityLabel="Select several transactions" onPress={() => selection.start()} style={{ flex: 1 }} variant="secondary">
                    Select
                  </LoadingButton>
                )
              ) : null}
            </View>
            {summary || total !== undefined ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
                <ClampedText numberOfLines={1} style={{ flex: 1, fontSize: fontSize.sm, color: colors.mutedForeground }}>
                  {[total === undefined ? null : transactionCountLabel(total), summary].filter(Boolean).join(" · ")}
                </ClampedText>
                {summary ? (
                  <LoadingButton onPress={clearNarrowing} variant="ghost">
                    Clear
                  </LoadingButton>
                ) : null}
              </View>
            ) : null}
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
