import { useApplicationsPages } from "@myjobhunter/api-client/hooks/useApplicationsPages";
import { useGetCompanyQuery, useGetCompanyResearchQuery } from "@myjobhunter/api-client/store/companiesApi";
import { useListCompanyPeopleQuery } from "@myjobhunter/api-client/store/peopleApi";
import { companyDeleteState } from "@myjobhunter/api-client/utils/companyDeleteState";
import { isNotFound } from "@platform/core/utils/isNotFound";
import { EmptyState, StaleDataBanner, useRefresh, useTheme, goBackOr, KeyboardAwareScroll } from "@platform/mobile";
import { useEffect, useState } from "react";
import { APPLICATION_SORTS, DEFAULT_APPLICATION_SORT } from "../../constants/applicationSorts";
import { COMPANY_DETAIL_MESSAGES as MESSAGES } from "../../constants/companyDetail";
import type { ApplicationSortKey } from "../../types/ApplicationSortKey";
import type { CompanyDetailScreenProps } from "../../types/CompanyDetailScreenProps";
import FindOnLinkedInSection from "../linkedin/FindOnLinkedInSection";
import PeopleSection from "../people/PeopleSection";
import CompanyApplicationsSection from "./CompanyApplicationsSection";
import CompanyDeleteAction from "./CompanyDeleteAction";
import CompanyDetailSkeleton from "./CompanyDetailSkeleton";
import CompanyHeader from "./CompanyHeader";
import CompanyOverviewSection from "./CompanyOverviewSection";
import CompanyResearchSection from "./CompanyResearchSection";

/**
 * One company, as the website's company page: its header and overview, the people saved there
 * and the searches for finding more, the AI research, the applications there, and Delete. Delete sits at the bottom, under the applications that decide it.
 */
export default function CompanyDetailScreen({ id }: CompanyDetailScreenProps) {
  const { spacing } = useTheme();
  // Set once a delete lands, so Delete can't be pressed again while the screen goes back.
  const [isLeaving, setIsLeaving] = useState(false);
  const [sortKey, setSortKey] = useState<ApplicationSortKey>(DEFAULT_APPLICATION_SORT);
  const sort = APPLICATION_SORTS[sortKey];
  const { currentData: company, error, isFetching, refetch } = useGetCompanyQuery(id);
  const research = useGetCompanyResearchQuery(id);
  const applications = useApplicationsPages({ company_id: id, sort: sort.field, order: sort.direction });
  const people = useListCompanyPeopleQuery(id);
  const { refresh, isRefreshing, refreshControl } = useRefresh(
    () => Promise.all([refetch(), research.refetch(), applications.refetch(), people.refetch()]),
    error,
  );

  useEffect(() => {
    if (isLeaving) goBackOr("/companies");
  }, [isLeaving]);

  if (!company && (isFetching || !error)) return <CompanyDetailSkeleton />;
  const isGone = isNotFound(error);
  // A 404 means it was deleted (on another device, say), even after it loaded: what's on screen
  // can't be acted on, so it isn't kept under the offline banner. Not while leaving after a delete here.
  if (!company || (isGone && !isLeaving)) {
    return (
      <EmptyState
        action={
          isGone
            ? { label: MESSAGES.back, onPress: () => goBackOr("/companies") }
            : { label: MESSAGES.tryAgain, onPress: refresh, isLoading: isRefreshing }
        }
        body={isGone ? MESSAGES.maybeDeleted : MESSAGES.tryAgainOffer}
        heading={isGone ? MESSAGES.cantFind : MESSAGES.couldntLoad}
      />
    );
  }

  // A failed refresh keeps what was loaded on screen under a banner; a failed next page says so itself.
  const isStale = Boolean(error) || Boolean(people.error && people.currentData) || (Boolean(applications.error) && applications.loadError === undefined && !applications.isLoadMoreError);

  return (
    <KeyboardAwareScroll
      contentContainerStyle={{ gap: spacing.xl, padding: spacing.lg }}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      refreshControl={refreshControl}
      testID="company-detail"
    >
      <StaleDataBanner isShown={isStale} />
      <CompanyHeader company={company} />
      <CompanyOverviewSection company={company} />
      <PeopleSection
        companyId={id}
        companyName={company.name}
        isError={people.isError && !people.isFetching}
        onRetry={async () => {
          await people.refetch();
        }}
        people={people.currentData?.items}
      />
      <FindOnLinkedInSection key={id} companyName={company.name} />
      <CompanyResearchSection companyId={id} companyName={company.name} />
      <CompanyApplicationsSection companyName={company.name} list={applications} onSortChange={setSortKey} sortKey={sortKey} />
      <CompanyDeleteAction
        company={company}
        deleteState={companyDeleteState(applications)}
        isLeaving={isLeaving}
        onDeleted={() => setIsLeaving(true)}
        onRefused={() => void applications.refetch()}
      />
    </KeyboardAwareScroll>
  );
}
