import { Link } from "react-router-dom";
import { BellRing, ChevronRight } from "lucide-react";
import { FOLLOW_UP_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/followUpMessages";
import { useListDuePeopleQuery } from "@myjobhunter/api-client/store/peopleApi";
import ListLoadError from "@/components/ListLoadError";

/** "N follow-ups due today", linking to them. Nothing at all when none are. */
export default function FollowUpsDueStrip() {
  const { data, isError, refetch } = useListDuePeopleQuery(undefined, { refetchOnMountOrArgChange: true });

  if (!data) {
    if (!isError) return null;
    return (
      <div className="mb-4">
        <ListLoadError message={MESSAGES.dueCheckFailed} retryLabel={MESSAGES.retry} onRetry={async () => refetch()} />
      </div>
    );
  }
  if (data.total === 0) return null;

  return (
    <Link
      to="/people?due=1"
      className="mb-4 flex min-h-[44px] items-center gap-2 rounded-lg border bg-card px-3 text-sm font-medium hover:bg-muted"
    >
      <BellRing size={16} aria-hidden="true" className="text-destructive" />
      <span className="flex-1">{MESSAGES.dueCount(data.total)}</span>
      <ChevronRight size={16} aria-hidden="true" />
    </Link>
  );
}
