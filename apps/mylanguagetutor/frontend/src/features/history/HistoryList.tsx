import { useNavigate } from "react-router-dom";
import { EmptyState } from "@platform/ui";
import { MessageCircle } from "lucide-react";
import { HISTORY_COPY } from "@mylanguagetutor/api-client/constants/historyCopy";
import { useGetDataRetentionQuery } from "@mylanguagetutor/api-client/store/dataRetentionApi";
import { useListSessionsQuery } from "@mylanguagetutor/api-client/store/sessionsApi";
import { transcriptRetentionNotice } from "@mylanguagetutor/api-client/utils/transcriptRetentionNotice";
import CatalogError from "@/features/catalog/CatalogError";
import HistorySkeleton from "@/features/history/HistorySkeleton";
import SessionRow from "@/features/history/SessionRow";

/** The learner's past conversations, newest first, with the retention window under them. */
export default function HistoryList() {
  const navigate = useNavigate();
  const { data, isError, refetch } = useListSessionsQuery();
  const { data: retention } = useGetDataRetentionQuery();

  if (isError && !data) return <CatalogError onRetry={() => void refetch()} message={HISTORY_COPY.loadFailed} />;
  if (!data) return <HistorySkeleton />;

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">{HISTORY_COPY.heading}</h1>
      {data.items.length === 0 ? (
        <EmptyState
          icon={<MessageCircle className="w-12 h-12" aria-hidden="true" />}
          heading={HISTORY_COPY.empty}
          body={HISTORY_COPY.emptyBody}
          action={{ label: HISTORY_COPY.startPracticing, onClick: () => navigate("/scenarios") }}
        />
      ) : (
        <ul className="space-y-3">
          {data.items.map((session) => (
            <SessionRow key={session.id} session={session} />
          ))}
        </ul>
      )}
      {data.total > data.items.length && (
        <p className="text-sm text-muted-foreground">{HISTORY_COPY.showingNewest(data.items.length)}</p>
      )}
      {retention && (
        <p className="text-sm text-muted-foreground">{transcriptRetentionNotice(retention.transcript_retention_days)}</p>
      )}
    </div>
  );
}
