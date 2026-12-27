import { Link } from "react-router-dom";
import { HISTORY_COPY } from "@mylanguagetutor/api-client/constants/historyCopy";
import { useGetSessionQuery } from "@mylanguagetutor/api-client/store/sessionsApi";
import { sessionDateLabel, turnCountLabel } from "@mylanguagetutor/api-client/utils/historyLabels";
import CatalogError from "@/features/catalog/CatalogError";
import ConversationSkeleton from "@/features/history/ConversationSkeleton";
import DeleteConversationButton from "@/features/history/DeleteConversationButton";
import PastTurn from "@/features/history/PastTurn";
import { useSessionLabels } from "@/features/history/useSessionLabels";
import type { TutorSessionDetail } from "@mylanguagetutor/api-client/types/tutor/tutor-session-detail";

const BACK_LINK = "inline-flex min-h-[44px] items-center text-sm underline";

function Conversation({ session }: { session: TutorSessionDetail }) {
  const { scenarioTitle, languageName } = useSessionLabels(session);
  return (
    <div className="space-y-4">
      <Link to="/history" className={BACK_LINK}>
        {HISTORY_COPY.back}
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold">{scenarioTitle}</h1>
          <p className="text-sm text-muted-foreground">
            {sessionDateLabel(session.created_at)} · {turnCountLabel(session.turn_count)}
          </p>
        </div>
        <DeleteConversationButton sessionId={session.id} />
      </div>
      {session.turns.length === 0 ? (
        <p className="text-sm text-muted-foreground">{HISTORY_COPY.noTurns}</p>
      ) : (
        <ol className="space-y-4">
          {session.turns.map((turn) => (
            <PastTurn key={turn.id} turn={turn} languageName={languageName} />
          ))}
        </ol>
      )}
    </div>
  );
}

interface PastConversationProps {
  sessionId: string;
}

/** One saved conversation, read-only; a missing one (deleted, or another learner's) says so. */
export default function PastConversation({ sessionId }: PastConversationProps) {
  const { data, error, refetch } = useGetSessionQuery(sessionId);
  if (data) return <Conversation session={data} />;
  if (error && "status" in error && error.status === 404) {
    return (
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold">{HISTORY_COPY.notFound}</h1>
        <p className="text-sm text-muted-foreground">{HISTORY_COPY.notFoundBody}</p>
        <Link to="/history" className={BACK_LINK}>
          {HISTORY_COPY.back}
        </Link>
      </div>
    );
  }
  if (error) return <CatalogError onRetry={() => void refetch()} message={HISTORY_COPY.loadFailed} />;
  return <ConversationSkeleton />;
}
