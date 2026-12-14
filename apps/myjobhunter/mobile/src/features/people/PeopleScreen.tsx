import { FOLLOW_UP_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/followUpMessages";
import { useListPeopleQuery } from "@myjobhunter/api-client/store/peopleApi";
import type { PeopleFilter } from "@myjobhunter/api-client/types/person/people-filter";
import { defaultPeopleFilter } from "@myjobhunter/api-client/utils/defaultPeopleFilter";
import { emptyPeopleFilterMessage } from "@myjobhunter/api-client/utils/emptyPeopleFilterMessage";
import { filterPeople } from "@myjobhunter/api-client/utils/filterPeople";
import { peopleFilterOptions } from "@myjobhunter/api-client/utils/peopleFilterOptions";
import { EmptyState, StaleDataBanner, useRefresh, useTheme } from "@platform/mobile";
import { router } from "expo-router";
import { useState } from "react";
import { FlatList, Text, View } from "react-native";
import type { PeopleScreenProps } from "../../types/PeopleScreenProps";
import PeopleFilterBar from "./PeopleFilterBar";
import PeopleScreenCard from "./PeopleScreenCard";
import PeopleScreenSkeleton from "./PeopleScreenSkeleton";

/** The website's People page: everyone saved, filtered by who is due for a follow-up or by outreach status. */
export default function PeopleScreen({ askedForDue }: PeopleScreenProps) {
  const { colors, spacing, fontSize } = useTheme();
  const { data, isError, isFetching, error, refetch } = useListPeopleQuery(undefined, { refetchOnMountOrArgChange: true, refetchOnFocus: true });
  const { isRefreshing, refresh, refreshControl } = useRefresh(refetch, error);
  const [filter, setFilter] = useState<PeopleFilter | null>(askedForDue ? "due" : null);

  // Settled once on a fresh list, so changing someone's status doesn't switch filters under the person.
  if (filter === null && data && !isFetching) setFilter(defaultPeopleFilter(data.items));

  const people = data?.items ?? [];
  const selected = filter ?? defaultPeopleFilter(people);
  const shown = filterPeople(people, selected);

  function emptyList() {
    if (!data) {
      if (!isError) return <PeopleScreenSkeleton />;
      return <EmptyState action={{ label: MESSAGES.retry, onPress: refresh, isLoading: isRefreshing }} body="" heading={MESSAGES.loadFailed} />;
    }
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

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <FlatList
        ListEmptyComponent={emptyList()}
        ListHeaderComponent={
          data ? (
            <View style={{ gap: spacing.md }}>
              <StaleDataBanner isShown={isError} />
              {people.length > 0 ? <PeopleFilterBar onChange={setFilter} options={peopleFilterOptions(people)} value={selected} /> : null}
            </View>
          ) : undefined
        }
        contentContainerStyle={{ gap: spacing.md, padding: spacing.lg }}
        contentInsetAdjustmentBehavior="automatic"
        data={shown}
        keyExtractor={(person) => person.id}
        refreshControl={refreshControl}
        renderItem={({ item }) => <PeopleScreenCard person={item} />}
        testID="people-list"
      />
    </View>
  );
}
