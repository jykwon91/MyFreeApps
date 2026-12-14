/**
 * Dashboard page — kanban board + side-drawer detail.
 *
 * URL state lives here (not in RootLayout): ``?app=<id>`` opens the drawer
 * for that application. Mount-time read enables deep-linking. Closing the
 * drawer ``replace``s the URL so back-button doesn't re-open it.
 */
import { useCallback } from "react";
import { useSearchParams } from "react-router-dom";
import KanbanBoard from "@/features/kanban/KanbanBoard";
import ApplicationDrawer from "@/features/applications/ApplicationDrawer";
import DashboardLoadError from "@/features/dashboard/DashboardLoadError";
import DashboardSkeleton from "@/features/dashboard/DashboardSkeleton";
import FollowUpsDueStrip from "@/features/dashboard/FollowUpsDueStrip";
import { useListApplicationsKanbanQuery } from "@myjobhunter/api-client/store/applicationsApi";

const APP_QUERY_PARAM = "app";

export default function Dashboard() {
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedAppId = searchParams.get(APP_QUERY_PARAM);

  const { data, isLoading, isError, isFetching, refetch } = useListApplicationsKanbanQuery();

  const selectCard = useCallback(
    (id: string) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set(APP_QUERY_PARAM, id);
          return next;
        },
        { replace: false },
      );
    },
    [setSearchParams],
  );

  const closeDrawer = useCallback(() => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete(APP_QUERY_PARAM);
        return next;
      },
      { replace: true },
    );
  }, [setSearchParams]);

  if (isLoading) {
    return <DashboardSkeleton />;
  }

  // No board and not loading means the request failed: say so, rather than
  // showing the empty state, which is only for a board that loaded empty.
  if (data === undefined) {
    return <DashboardLoadError onRetry={() => void refetch()} isRetrying={isFetching} />;
  }

  const items = data.items;

  return (
    <>
      <KanbanBoard items={items} onSelectCard={selectCard} isStale={isError} notice={<FollowUpsDueStrip />} />
      <ApplicationDrawer applicationId={selectedAppId} onClose={closeDrawer} />
    </>
  );
}
