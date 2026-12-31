import { useGetRecentVisitsQuery } from "@myfoodlog/api-client/store/visitsApi";
import { EmptyState, errorName, LoadingButton, SectionError, useTheme } from "@platform/mobile";
import { useEffect } from "react";
import { View } from "react-native";
import { FINISH_VISIT_COPY } from "../../constants/finishVisit";
import { finishNudge } from "../../services/nudge/nudgeService";
import FinishVisitForm from "./FinishVisitForm";
import FinishVisitSkeleton from "./FinishVisitSkeleton";

/**
 * Where a "finish your visit" reminder lands: the visit, found among the latest by its own id (a visit still waiting
 * to sync isn't on the server to find yet). Opening it is the end of the reminder, so the geofence and the notification
 * for it come down.
 */
export default function FinishVisitScreen({ visitClientId }: { visitClientId: string }) {
  const { spacing } = useTheme();
  const recent = useGetRecentVisitsQuery();
  const visit = recent.data?.items.find((item) => item.client_id === visitClientId);

  useEffect(() => {
    finishNudge(visitClientId).catch((error: unknown) => console.warn("Couldn't clear the reminder", errorName(error)));
  }, [visitClientId]);

  if (recent.isLoading) {
    return (
      <View style={{ padding: spacing.lg }}>
        <FinishVisitSkeleton />
      </View>
    );
  }
  if (visit !== undefined) return <FinishVisitForm visit={visit} />;
  return (
    <View style={{ padding: spacing.lg, gap: spacing.lg }}>
      {recent.isError ? (
        <SectionError message={FINISH_VISIT_COPY.loadFailed} onRetry={() => recent.refetch()} retryLabel={FINISH_VISIT_COPY.retry} retryingLabel={FINISH_VISIT_COPY.retrying} />
      ) : (
        <>
          <EmptyState body={FINISH_VISIT_COPY.notSyncedBody} heading={FINISH_VISIT_COPY.notSyncedHeading} />
          <LoadingButton isLoading={recent.isFetching} loadingText={FINISH_VISIT_COPY.checkingAgain} onPress={() => recent.refetch()} variant="secondary">
            {FINISH_VISIT_COPY.checkAgain}
          </LoadingButton>
        </>
      )}
    </View>
  );
}
