import { FOLLOW_UP_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/followUpMessages";
import { useGetLinkedInSummaryQuery } from "@myjobhunter/api-client/store/linkedinConnectionsApi";
import { useListPeopleQuery } from "@myjobhunter/api-client/store/peopleApi";
import type { PeopleFilter } from "@myjobhunter/api-client/types/person/people-filter";
import type { Person } from "@myjobhunter/api-client/types/person/person";
import { defaultPeopleFilter } from "@myjobhunter/api-client/utils/defaultPeopleFilter";
import { emptyPeopleFilterMessage } from "@myjobhunter/api-client/utils/emptyPeopleFilterMessage";
import { filterPeople } from "@myjobhunter/api-client/utils/filterPeople";
import { peopleFilterOptions } from "@myjobhunter/api-client/utils/peopleFilterOptions";
import { EmptyState, focusForScreenReader, StaleDataBanner, useRefresh, useTheme } from "@platform/mobile";
import { router } from "expo-router";
import { useRef, useState, type ComponentRef } from "react";
import { FlatList, Text, View } from "react-native";
import { PHONE_PEOPLE_MESSAGES } from "../../constants/people";
import type { PeopleScreenProps } from "../../types/PeopleScreenProps";
import ConnectionsCard from "../connections/ConnectionsCard";
import ConnectionsEntry from "../connections/ConnectionsEntry";
import PeopleFilterBar from "./PeopleFilterBar";
import PeopleScreenCard from "./PeopleScreenCard";
import PeopleScreenSkeleton from "./PeopleScreenSkeleton";
import PersonOutreachHost from "./PersonOutreachHost";

/** The website's People page: everyone saved, filtered by who is due for a follow-up or by outreach status. */
export default function PeopleScreen({ askedForDue }: PeopleScreenProps) {
  const { colors, spacing, fontSize } = useTheme();
  const { data, isError, isFetching, startedTimeStamp, error, refetch } = useListPeopleQuery(undefined, { refetchOnMountOrArgChange: true, refetchOnFocus: true });
  // The one subscription that reloads the count on opening and on coming back; the card and the line above the list read it.
  // Pulling down reloads the connections count too: after an import with no answer, it is how to see what landed.
  const summary = useGetLinkedInSummaryQuery(undefined, { refetchOnMountOrArgChange: true, refetchOnFocus: true });
  const { isRefreshing, refresh, refreshControl } = useRefresh(() => Promise.all([refetch(), summary.refetch()]), [error, summary.error]);
  const listRef = useRef<FlatList<Person>>(null);
  const connectionsHeading = useRef<ComponentRef<typeof Text>>(null);
  const [filter, setFilter] = useState<PeopleFilter | null>(askedForDue ? "due" : null);
  const [openedAt] = useState(() => Date.now());
  // A reload already running when the screen opens is this visit's: the query doesn't start a second one beside it.
  const [wasLoadingAtOpen] = useState(isFetching);
  // A list cached from an earlier visit is old, whether that visit ended well or not: the first render comes before
  // this visit's reload starts. So the list settles on a reload that started since the screen opened (or was already
  // running then) and has ended, and after a failed one the old list is all there is.
  const isListSettled = data !== undefined && !isFetching && startedTimeStamp !== undefined && (startedTimeStamp >= openedAt || wasLoadingAtOpen);

  // Settled once on a fresh list, so changing someone's status doesn't switch filters under the person.
  if (filter === null && data && isListSettled) setFilter(defaultPeopleFilter(data.items));

  const people = data?.items ?? [];
  const selected = filter ?? defaultPeopleFilter(people);
  const shown = filterPeople(people, selected);

  // The first filter is picked from the reloaded list, so until then there are no cards under a filter to be wrong.
  const isSettling = filter === null && !isListSettled;

  function emptyList() {
    if (!data) {
      if (!isError) return <PeopleScreenSkeleton />;
      return (
        <EmptyState
          action={{ label: MESSAGES.retry, onPress: refresh, isLoading: isRefreshing }}
          body={PHONE_PEOPLE_MESSAGES.tryAgainOffer}
          heading={MESSAGES.loadFailed}
        />
      );
    }
    if (isSettling) return <PeopleScreenSkeleton />;
    if (people.length === 0) {
      return (
        <EmptyState
          action={{ label: MESSAGES.browseCompanies, onPress: () => router.push("/companies") }}
          body={MESSAGES.noneBody}
          heading={MESSAGES.noneHeading}
        />
      );
    }
    return <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>{emptyPeopleFilterMessage(selected)}</Text>;
  }

  // The card is at the end of the list: the screen reader's cursor goes there too, or it stays on the line that was pressed.
  function jumpToConnections() {
    listRef.current?.scrollToEnd();
    // After the scroll has started, as the other screens that move the cursor do.
    setTimeout(() => focusForScreenReader(connectionsHeading.current), 0);
  }

  return (
    <PersonOutreachHost>
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <FlatList
          ref={listRef}
          ListEmptyComponent={emptyList()}
          ListFooterComponent={data && !isSettling ? <ConnectionsCard headingRef={connectionsHeading} /> : undefined}
          ListHeaderComponent={
            data && !isSettling ? (
              <View style={{ gap: spacing.md }}>
                <StaleDataBanner isShown={isError} />
                {people.length > 0 ? <ConnectionsEntry onPress={jumpToConnections} /> : null}
                {people.length > 0 ? <PeopleFilterBar onChange={setFilter} options={peopleFilterOptions(people)} value={selected} /> : null}
              </View>
            ) : undefined
          }
          contentContainerStyle={{ gap: spacing.md, padding: spacing.lg }}
          contentInsetAdjustmentBehavior="automatic"
          data={isSettling ? [] : shown}
          keyExtractor={(person) => person.id}
          refreshControl={refreshControl}
          renderItem={({ item }) => <PeopleScreenCard person={item} />}
          testID="people-list"
        />
      </View>
    </PersonOutreachHost>
  );
}
