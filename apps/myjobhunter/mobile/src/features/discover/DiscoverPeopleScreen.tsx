import { DISCOVER_PEOPLE_MESSAGES } from "@myjobhunter/api-client/constants/discoverPeopleMessages";
import { useGetCompanyQuery } from "@myjobhunter/api-client/store/companiesApi";
import { useListCompanyPeopleQuery } from "@myjobhunter/api-client/store/peopleApi";
import { isNotFound } from "@platform/core/utils/isNotFound";
import { EmptyState, goBackOr, KeyboardAwareScroll, StaleDataBanner, useRefresh, useTheme } from "@platform/mobile";
import { Stack } from "expo-router";
import { COMPANY_DETAIL_MESSAGES } from "../../constants/companyDetail";
import { PHONE_DISCOVER_PEOPLE_MESSAGES as PHONE } from "../../constants/discoverPeople";
import type { DiscoverPeopleScreenProps } from "../../types/DiscoverPeopleScreenProps";
import FindOnLinkedIn from "../linkedin/FindOnLinkedIn";
import PeopleSection from "../people/PeopleSection";
import DiscoverPeopleSkeleton from "./DiscoverPeopleSkeleton";

/**
 * The people at a posting's company and the searches that find more, as the website's drawer from a
 * Discovery posting. A screen rather than a sheet, so the toasts of saving and removing show above it.
 * The company's name comes from the company itself, never from the link, so a link to a company the
 * user does not have says so instead of searching for text someone put in it.
 */
export default function DiscoverPeopleScreen({ companyId, roleTitle }: DiscoverPeopleScreenProps) {
  const { spacing } = useTheme();
  const company = useGetCompanyQuery(companyId);
  const people = useListCompanyPeopleQuery(companyId);
  const { isRefreshing, refresh, refreshControl } = useRefresh(() => Promise.all([company.refetch(), people.refetch()]), company.error ?? people.error);
  const { currentData: loaded } = company;

  if (!loaded && (company.isFetching || !company.error)) return <DiscoverPeopleSkeleton />;
  if (!loaded) {
    const isGone = isNotFound(company.error);
    return (
      <EmptyState
        action={
          isGone
            ? { label: PHONE.back, onPress: () => goBackOr("/discover") }
            : { label: COMPANY_DETAIL_MESSAGES.tryAgain, onPress: refresh, isLoading: isRefreshing }
        }
        body={isGone ? COMPANY_DETAIL_MESSAGES.maybeDeleted : COMPANY_DETAIL_MESSAGES.tryAgainOffer}
        heading={isGone ? PHONE.cantFind : COMPANY_DETAIL_MESSAGES.couldntLoad}
      />
    );
  }

  return (
    <KeyboardAwareScroll
      contentContainerStyle={{ gap: spacing.xl, padding: spacing.lg }}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      refreshControl={refreshControl}
      testID="discover-people"
    >
      <Stack.Screen options={{ title: DISCOVER_PEOPLE_MESSAGES.title(loaded.name) }} />
      <StaleDataBanner isShown={Boolean(company.error || (people.error && people.currentData))} />
      <PeopleSection
        companyId={companyId}
        companyName={loaded.name}
        isError={people.isError && !people.isFetching}
        onRetry={async () => {
          await people.refetch();
        }}
        people={people.currentData?.items}
      />
      <FindOnLinkedIn companyName={loaded.name} key={companyId} roleTitle={roleTitle} />
    </KeyboardAwareScroll>
  );
}
