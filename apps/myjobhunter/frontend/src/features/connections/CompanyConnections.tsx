import { useState } from "react";
import { LINKEDIN_CONNECTION_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/linkedInConnectionMessages";
import { PERSON_MESSAGES } from "@myjobhunter/api-client/constants/personMessages";
import {
  useGetLinkedInSummaryQuery,
  useListCompanyConnectionsQuery,
} from "@myjobhunter/api-client/store/linkedinConnectionsApi";
import ListLoadError from "@/components/ListLoadError";
import PeopleListSkeleton from "@/features/people/PeopleListSkeleton";
import type { CompanyConnectionsProps } from "@/types/connections/company-connections-props";
import CompanyConnectionRow from "./CompanyConnectionRow";

/** A large employer can have hundreds; the rest wait behind "Show all". */
const FIRST_SHOWN = 10;

/** "People you already know at {company}". Nothing at all without an import or a match. */
export default function CompanyConnections({ companyId, companyName, applicationId }: CompanyConnectionsProps) {
  const summary = useGetLinkedInSummaryQuery();
  const hasImport = (summary.data?.count ?? 0) > 0;
  const list = useListCompanyConnectionsQuery(companyId, { skip: !hasImport });
  const [showAll, setShowAll] = useState(false);

  if (summary.isError && !summary.data) {
    return <ListLoadError message={MESSAGES.atCompanyFailed} retryLabel={MESSAGES.retry} onRetry={async () => summary.refetch()} />;
  }
  if (!hasImport) return null;
  const items = list.currentData?.items;
  if (items && items.length === 0) return null;

  const shown = showAll ? items : items?.slice(0, FIRST_SHOWN);
  const title = MESSAGES.atCompany(companyName ?? PERSON_MESSAGES.thisCompany);

  return (
    <div className="mt-4" role="group" aria-label={title}>
      <h3 className="text-xs font-medium text-muted-foreground mb-2">{title}</h3>
      {!items && list.isError && !list.isFetching ? (
        <ListLoadError message={MESSAGES.atCompanyFailed} retryLabel={MESSAGES.retry} onRetry={async () => list.refetch()} />
      ) : null}
      {!items && !(list.isError && !list.isFetching) ? <PeopleListSkeleton /> : null}
      {shown ? (
        <ul className="space-y-2">
          {shown.map((connection) => (
            <CompanyConnectionRow key={connection.id} connection={connection} companyId={companyId} applicationId={applicationId} />
          ))}
        </ul>
      ) : null}
      {items && shown && shown.length < items.length ? (
        <button type="button" onClick={() => setShowAll(true)} className="min-h-[44px] px-1 text-xs text-primary hover:underline">
          {MESSAGES.showAll(items.length)}
        </button>
      ) : null}
    </div>
  );
}
