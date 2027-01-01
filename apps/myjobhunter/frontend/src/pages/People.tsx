/**
 * Everyone saved, filtered by who is due for a follow-up or by outreach status.
 * ``?due=1`` (the Dashboard's strip) opens on Due.
 */
import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Users } from "lucide-react";
import { EmptyState } from "@platform/ui";
import { FOLLOW_UP_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/followUpMessages";
import { useListPeopleQuery } from "@myjobhunter/api-client/store/peopleApi";
import type { PeopleFilter } from "@myjobhunter/api-client/types/person/people-filter";
import { defaultPeopleFilter } from "@myjobhunter/api-client/utils/defaultPeopleFilter";
import { emptyPeopleFilterMessage } from "@myjobhunter/api-client/utils/emptyPeopleFilterMessage";
import { filterPeople } from "@myjobhunter/api-client/utils/filterPeople";
import { peopleFilterOptions } from "@myjobhunter/api-client/utils/peopleFilterOptions";
import ListLoadError from "@/components/ListLoadError";
import ConnectionsImport from "@/features/connections/ConnectionsImport";
import PeopleFilterChips from "@/features/people/PeopleFilterChips";
import PeoplePageRow from "@/features/people/PeoplePageRow";
import PeoplePageSkeleton from "@/features/people/PeoplePageSkeleton";

export default function People() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const askedForDue = searchParams.has("due");
  const { data, isError, isFetching, startedTimeStamp, refetch } = useListPeopleQuery(undefined, { refetchOnMountOrArgChange: true });
  const [filter, setFilter] = useState<PeopleFilter | null>(askedForDue ? "due" : null);
  const [openedAt] = useState(() => Date.now());
  // A reload already running when the page opens is this visit's: the query doesn't start a second one beside it.
  const [wasLoadingAtOpen] = useState(isFetching);
  // A list cached from the last visit is old: the first render comes before this visit's reload starts, with
  // isFetching still false. So the list is settled once a reload started since the page opened (or was already
  // running then) has ended; after a failed one the cached list is all there is.
  const isListSettled = data !== undefined && !isFetching && startedTimeStamp !== undefined && (startedTimeStamp >= openedAt || wasLoadingAtOpen);

  // Settled once on a fresh list, so changing someone's status doesn't switch filters under the user.
  if (filter === null && isListSettled) setFilter(defaultPeopleFilter(data.items));

  function body() {
    // Until a filter is chosen from this visit's list, the cached one is not drawn under a default it would pick.
    if (!data || (filter === null && !isListSettled)) {
      if (isError && !data) return <ListLoadError message={MESSAGES.loadFailed} retryLabel={MESSAGES.retry} onRetry={async () => refetch()} />;
      return <PeoplePageSkeleton />;
    }
    const stale = isError ? (
      <ListLoadError message={MESSAGES.staleList} retryLabel={MESSAGES.retry} onRetry={async () => refetch()} />
    ) : null;
    if (data.items.length === 0) {
      return (
        <>
          {stale}
          <EmptyState
            icon={<Users className="w-12 h-12" />}
            heading={MESSAGES.noneHeading}
            body={MESSAGES.noneBody}
            action={{ label: MESSAGES.browseCompanies, onClick: () => navigate("/companies") }}
          />
        </>
      );
    }
    const selected = filter ?? defaultPeopleFilter(data.items);
    const shown = filterPeople(data.items, selected);
    return (
      <>
        {stale}
        <PeopleFilterChips options={peopleFilterOptions(data.items)} value={selected} onChange={setFilter} />
        {shown.length === 0 ? (
          <p className="text-sm text-muted-foreground border rounded-lg p-3 bg-muted/30">{emptyPeopleFilterMessage(selected)}</p>
        ) : (
          <ul className="space-y-2">
            {shown.map((person) => (
              <PeoplePageRow key={person.id} person={person} />
            ))}
          </ul>
        )}
      </>
    );
  }

  return (
    <div className="p-4 sm:p-8 space-y-6">
      <h1 className="text-2xl font-semibold">{MESSAGES.pageTitle}</h1>
      {body()}
      <ConnectionsImport />
    </div>
  );
}
