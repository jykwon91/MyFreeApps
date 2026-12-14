import { useGetApplicationQuery, useListApplicationEventsQuery } from "@myjobhunter/api-client/store/applicationsApi";
import { useGetCompanyQuery } from "@myjobhunter/api-client/store/companiesApi";
import { useListCompanyPeopleQuery } from "@myjobhunter/api-client/store/peopleApi";
import { useDocumentsPages } from "@myjobhunter/api-client/hooks/useDocumentsPages";
import { currentKanbanColumn } from "@myjobhunter/api-client/utils/currentKanbanColumn";
import { isNotFound } from "@platform/core/utils/isNotFound";
import { EmptyState, KeyboardAwareScroll, StaleDataBanner, useRefresh, useTheme, goBackOr } from "@platform/mobile";
import { useEffect, useState } from "react";
import { APPLICATION_DETAIL_MESSAGES as MESSAGES } from "../../constants/applicationDetail";
import type { ApplicationDetailScreenProps } from "../../types/ApplicationDetailScreenProps";
import FindOnLinkedInSection from "../linkedin/FindOnLinkedInSection";
import PeopleSection from "../people/PeopleSection";
import ApplicationActions from "./ApplicationActions";
import ApplicationDetailSkeleton from "./ApplicationDetailSkeleton";
import ApplicationHeader from "./ApplicationHeader";
import DocumentsSection from "./DocumentsSection";
import EventsSection from "./EventsSection";
import NotesSection from "./NotesSection";
import OverviewSection from "./OverviewSection";

/** One application: its header and actions, overview, notes, timeline, documents, people and LinkedIn searches. */
export default function ApplicationDetailScreen({ id }: ApplicationDetailScreenProps) {
  const { spacing } = useTheme();
  // Set once a delete lands: the leave guards stand down first, then the screen goes back.
  const [isLeaving, setIsLeaving] = useState(false);
  const { currentData: application, error, isFetching, refetch } = useGetApplicationQuery(id);
  const events = useListApplicationEventsQuery(id);
  const documents = useDocumentsPages({ application_id: id });
  // After the id changes the rows held are the previous application's, until this one's first page arrives or fails.
  const hasCurrentDocuments = documents.hasData && !documents.isFiltering && documents.loadError === undefined;
  const company = useGetCompanyQuery(application?.company_id ?? "", { skip: !application?.company_id });
  const people = useListCompanyPeopleQuery(application?.company_id ?? "", { skip: !application?.company_id });
  const { refresh, isRefreshing, refreshControl } = useRefresh(
    // A query that hasn't started (no application yet) can't be refetched.
    () => Promise.all([refetch(), events.refetch(), documents.refetch(), application ? people.refetch() : null]),
    error,
  );

  useEffect(() => {
    if (isLeaving) goBackOr("/applications");
  }, [isLeaving]);

  if (!application && (isFetching || !error)) return <ApplicationDetailSkeleton />;
  const isGone = isNotFound(error);
  // A 404 means it was deleted (on another device, say), even after it loaded: what's on screen
  // can't be acted on, so it isn't kept under the offline banner. Not while leaving after a delete here.
  if (!application || (isGone && !isLeaving)) {
    return (
      <EmptyState
        action={
          isGone
            ? { label: MESSAGES.back, onPress: () => goBackOr("/applications") }
            : { label: MESSAGES.tryAgain, onPress: refresh, isLoading: isRefreshing }
        }
        body={isGone ? MESSAGES.maybeDeleted : MESSAGES.tryAgainOffer}
        heading={isGone ? MESSAGES.cantFind : MESSAGES.couldntLoad}
      />
    );
  }

  const column = currentKanbanColumn(application.events);
  // A company that won't load shouldn't hold the screen up: the header says so, with a retry, and the rest stays usable.
  const companyName = company.currentData?.name ?? null;
  // Any section still showing what it loaded before a failed refresh; a failed next page says so itself.
  const isStale =
    Boolean(error) ||
    Boolean(events.error && events.currentData) ||
    Boolean(people.error && people.currentData) ||
    (documents.error !== undefined && hasCurrentDocuments && !documents.isLoadMoreError);

  return (
    <KeyboardAwareScroll
      contentContainerStyle={{ gap: spacing.xl, padding: spacing.lg }}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      refreshControl={refreshControl}
      testID="application-detail"
    >
      <StaleDataBanner isShown={isStale} />
      <ApplicationHeader application={application} column={column}
        companyFailed={company.isError}
        companyName={companyName}
        onRetryCompany={company.refetch}
      />
      <ApplicationActions application={application} column={column} isLeaving={isLeaving} onDeleted={() => setIsLeaving(true)} />
      <OverviewSection application={application} />
      <NotesSection applicationId={id} isLeaving={isLeaving} notes={application.notes} />
      <EventsSection
        applicationId={id}
        events={events.currentData?.items}
        isError={Boolean(events.error)}
        isLoading={!events.currentData && events.isFetching}
        onRetry={async () => {
          await events.refetch();
        }}
      />
      <DocumentsSection
        applicationId={id}
        documents={hasCurrentDocuments ? documents.documents : undefined}
        hasNextPage={documents.hasNextPage}
        isError={documents.error !== undefined}
        isLoading={documents.isLoading || documents.isFiltering}
        isLoadMoreError={documents.isLoadMoreError}
        isLoadingMore={documents.isFetchingNextPage}
        onLoadMore={documents.loadMore}
        onRetry={async () => {
          await documents.refetch();
        }}
        total={documents.total}
      />
      <PeopleSection
        applicationId={id}
        companyId={application.company_id}
        companyName={companyName}
        isError={people.isError && !people.isFetching}
        onRetry={async () => {
          await people.refetch();
        }}
        people={people.currentData?.items}
      />
      {/* The searches need the company's name; the header offers the retry when it won't load. */}
      {companyName !== null || !company.isError ? (
        <FindOnLinkedInSection key={application.company_id} companyName={companyName ?? undefined} roleTitle={application.role_title} />
      ) : null}
    </KeyboardAwareScroll>
  );
}
