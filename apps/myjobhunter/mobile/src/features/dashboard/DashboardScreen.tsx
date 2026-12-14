import { useListApplicationsKanbanQuery } from "@myjobhunter/api-client/store/applicationsApi";
import { useListDuePeopleQuery } from "@myjobhunter/api-client/store/peopleApi";
import type { KanbanColumn } from "@myjobhunter/api-client/types/kanban/kanban-column";
import { groupKanbanItems } from "@myjobhunter/api-client/utils/groupKanbanItems";
import { EmptyState, OptionSheet, StaleDataBanner, useRefresh, useTheme } from "@platform/mobile";
import { router } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { FlatList, View } from "react-native";
import { APPLICATION_DETAIL_MESSAGES } from "../../constants/applicationDetail";
import { DASHBOARD_MESSAGES as MESSAGES } from "../../constants/dashboard";
import { STAGE_OPTIONS } from "../../constants/stageOptions";
import { dashboardRows } from "../../lib/dashboardRows";
import type { KanbanItem } from "@myjobhunter/api-client/types/kanban/kanban-item";
import type { BoardMoveTarget } from "../../types/BoardMoveTarget";
import type { DashboardRow } from "../../types/DashboardRow";
import DashboardListRow from "./DashboardListRow";
import DashboardSkeleton from "./DashboardSkeleton";
import DashboardSummary from "./DashboardSummary";
import FollowUpsDueBanner from "./FollowUpsDueBanner";
import { useBoardMoves } from "./useBoardMoves";
import { useDashboardFolds } from "./useDashboardFolds";
import { useStageScroll } from "./useStageScroll";

/** The website's /dashboard: every application on a board by stage, to open or move to another stage. */
export default function DashboardScreen() {
  const { spacing } = useTheme();
  // Back in the foreground, the board reloads, so its stage ages are today's.
  const board = useListApplicationsKanbanQuery(undefined, { refetchOnFocus: true });
  const due = useListDuePeopleQuery(undefined, { refetchOnMountOrArgChange: true, refetchOnFocus: true });
  const { isRefreshing, refresh, refreshControl } = useRefresh(() => {
    void due.refetch();
    return board.refetch();
  }, board.error);
  const { movingIds, moveTo } = useBoardMoves();
  const { layout, toggleLane, setClosedOpen } = useDashboardFolds();
  const [moveTarget, setMoveTarget] = useState<BoardMoveTarget | null>(null);

  // One handler each for every row, so a screen state change (pull to refresh, the move sheet) leaves the rows alone.
  const onMove = useCallback((item: KanbanItem, column: KanbanColumn) => setMoveTarget({ item, column }), []);
  const onOpen = useCallback((item: KanbanItem) => router.push(`/applications/${item.id}`), []);
  const onToggleClosed = useCallback((isOpen: boolean) => setClosedOpen(!isOpen), [setClosedOpen]);
  const items = board.data?.items;
  const itemsByColumn = useMemo(() => groupKanbanItems(items ?? []), [items]);
  const rows = useMemo(() => (layout === null ? [] : dashboardRows(itemsByColumn, layout)), [itemsByColumn, layout]);
  const { list, scrollToStage, onScrollToIndexFailed, onHeaderLayout } = useStageScroll(rows);
  const counts = useMemo(
    () => ({
      applied: itemsByColumn.applied.length,
      interviewing: itemsByColumn.interviewing.length,
      offer: itemsByColumn.offer.length,
      closed: itemsByColumn.closed.length,
    }),
    [itemsByColumn],
  );
  // Stage ages count from when the board last loaded, so they stay put between refreshes.
  const loadedAt = board.fulfilledTimeStamp ?? 0;
  const renderRow = useCallback(
    ({ item: row }: { item: DashboardRow }) => (
      <DashboardListRow movingIds={movingIds} now={loadedAt} onMove={onMove} onOpen={onOpen} onToggleClosed={onToggleClosed} onToggleLane={toggleLane} row={row} />
    ),
    [movingIds, loadedAt, onMove, onOpen, onToggleClosed, toggleLane],
  );
  const hasCards = layout !== null && items !== undefined && items.length > 0;
  const isStale = items !== undefined && board.isError;

  function showStage(column: KanbanColumn): void {
    // Closed is folded away until opened; tapping its tile opens it, and the scroll waits for it to open.
    if (column === "closed" && layout?.isClosedOpen === false) setClosedOpen(true);
    scrollToStage(column);
  }

  // The folds are read with the board, so it never opens one way and then jumps to another.
  const emptyList = board.isLoading || layout === null ? (
    <DashboardSkeleton />
  ) : items === undefined ? (
    <EmptyState action={{ label: MESSAGES.tryAgain, onPress: refresh, isLoading: isRefreshing }} body={MESSAGES.tryAgainOffer} heading={MESSAGES.couldntLoad} />
  ) : (
    <EmptyState action={{ label: MESSAGES.analyze, onPress: () => router.push("/analyze") }} body={MESSAGES.noneBody} heading={MESSAGES.noneHeading} />
  );

  const header = (
    <View onLayout={onHeaderLayout} testID="dashboard-header">
      <FollowUpsDueBanner
        count={due.data?.total}
        // A board that didn't load already says so, with its own Try again.
        isError={due.isError && items !== undefined}
        onOpen={() => router.push("/people?due=1")}
        onRetry={() => void due.refetch()}
      />
      {hasCards ? (
        <DashboardSummary counts={counts} isStale={isStale} onShowStage={showStage} total={items.length} />
      ) : (
        <StaleDataBanner isShown={isStale} style={{ margin: spacing.lg }} />
      )}
    </View>
  );

  return (
    <View style={{ flex: 1 }}>
      <FlatList
        ListEmptyComponent={emptyList}
        ListFooterComponent={<View style={{ height: spacing.xl }} />}
        ListHeaderComponent={header}
        data={hasCards ? rows : []}
        keyExtractor={(row) => row.key}
        onScrollToIndexFailed={onScrollToIndexFailed}
        ref={list}
        refreshControl={refreshControl}
        renderItem={renderRow}
        testID="dashboard-list"
      />
      <OptionSheet
        description={moveTarget ? `${moveTarget.item.role_title}, ${moveTarget.item.company_name}` : undefined}
        isOpen={moveTarget !== null}
        onClose={() => setMoveTarget(null)}
        onSelect={(target) => {
          setMoveTarget(null);
          if (moveTarget) void moveTo(moveTarget.item, moveTarget.column, target);
        }}
        options={STAGE_OPTIONS}
        title={APPLICATION_DETAIL_MESSAGES.stageTitle}
        value={moveTarget?.column ?? "applied"}
      />
    </View>
  );
}
