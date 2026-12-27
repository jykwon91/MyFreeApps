import { Link } from "react-router-dom";
import { HISTORY_COPY } from "@mylanguagetutor/api-client/constants/historyCopy";
import { sessionDateLabel, turnCountLabel } from "@mylanguagetutor/api-client/utils/historyLabels";
import type { TutorSession } from "@mylanguagetutor/api-client/types/tutor/tutor-session";
import { useSessionLabels } from "@/features/history/useSessionLabels";

interface SessionRowProps {
  session: TutorSession;
}

/** One past conversation: what it was, when, how much was said. Never a count of mistakes. */
export default function SessionRow({ session }: SessionRowProps) {
  const { scenarioTitle } = useSessionLabels(session);
  return (
    <li>
      <Link
        to={`/history/${session.id}`}
        className="block min-h-[44px] rounded-lg border p-4 hover:bg-muted focus-visible:outline focus-visible:outline-2"
      >
        <span className="block text-base font-medium">{scenarioTitle}</span>
        <span className="block text-sm text-muted-foreground">
          {sessionDateLabel(session.created_at)} · {turnCountLabel(session.turn_count)}
          {session.status === "active" && ` · ${HISTORY_COPY.unfinished}`}
        </span>
      </Link>
    </li>
  );
}
