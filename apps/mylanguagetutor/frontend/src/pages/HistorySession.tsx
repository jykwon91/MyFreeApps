import { Navigate, useParams } from "react-router-dom";
import PastConversation from "@/features/history/PastConversation";

/** /history/:sessionId -- one past conversation, read-only, with delete. */
export default function HistorySession() {
  const { sessionId } = useParams();
  if (!sessionId) return <Navigate to="/history" replace />;
  return (
    <div className="p-4 sm:p-6 max-w-2xl">
      <PastConversation sessionId={sessionId} />
    </div>
  );
}
