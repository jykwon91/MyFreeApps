import { PERSON_MESSAGES } from "@myjobhunter/api-client/constants/personMessages";
import { useListCompanyPeopleQuery } from "@myjobhunter/api-client/store/peopleApi";
import { KeyboardAwareScroll, StaleDataBanner, useRefresh, useTheme } from "@platform/mobile";
import type { DiscoverPeopleScreenProps } from "../../types/DiscoverPeopleScreenProps";
import FindOnLinkedIn from "../linkedin/FindOnLinkedIn";
import PeopleSection from "../people/PeopleSection";

/**
 * The people at a posting's company and the searches that find more, as the website's drawer from a
 * Discovery posting. A screen rather than a sheet, so the toasts of saving and removing show above it.
 */
export default function DiscoverPeopleScreen({ companyId, companyName, roleTitle }: DiscoverPeopleScreenProps) {
  const { spacing } = useTheme();
  const people = useListCompanyPeopleQuery(companyId);
  const { refreshControl } = useRefresh(() => people.refetch(), people.error);
  const name = companyName ?? PERSON_MESSAGES.thisCompany;
  return (
    <KeyboardAwareScroll
      contentContainerStyle={{ gap: spacing.xl, padding: spacing.lg }}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      refreshControl={refreshControl}
      testID="discover-people"
    >
      <StaleDataBanner isShown={Boolean(people.error && people.currentData)} />
      <PeopleSection
        companyId={companyId}
        companyName={companyName}
        isError={people.isError && !people.isFetching}
        onRetry={async () => {
          await people.refetch();
        }}
        people={people.currentData?.items}
      />
      <FindOnLinkedIn companyName={name} key={companyId} roleTitle={roleTitle} />
    </KeyboardAwareScroll>
  );
}
