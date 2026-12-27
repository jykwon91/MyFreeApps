import { PERSON_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/personMessages";
import type { Person } from "@myjobhunter/api-client/types/person/person";
import { splitPeopleByApplication } from "@myjobhunter/api-client/utils/splitPeopleByApplication";
import { LoadingButton, SectionError, useTheme } from "@platform/mobile";
import { useState } from "react";
import { View } from "react-native";
import type { PeopleSectionProps } from "../../types/PeopleSectionProps";
import CompanyConnections from "../connections/CompanyConnections";
import SectionHeading from "../applicationDetail/SectionHeading";
import SectionSkeletonCards from "../applicationDetail/SectionSkeletonCards";
import PeopleList from "./PeopleList";
import PersonOutreachHost from "./PersonOutreachHost";
import PersonSheet from "./PersonSheet";

/** The people saved at a company: add, edit and remove, split on an application, as on the website. */
export default function PeopleSection({ companyId, companyName, applicationId, people, isError, onRetry }: PeopleSectionProps) {
  const { spacing } = useTheme();
  // Null while closed; `person: null` adds someone new.
  const [sheet, setSheet] = useState<{ person: Person | null } | null>(null);
  const edit = (person: Person) => setSheet({ person });

  function body() {
    if (!people) {
      if (isError) return <SectionError message={MESSAGES.loadFailed} onRetry={onRetry} retryLabel={MESSAGES.retry} />;
      return <SectionSkeletonCards label={MESSAGES.loading} testID="people-skeleton" />;
    }
    if (applicationId === undefined) return <PeopleList emptyText={MESSAGES.empty} onEdit={edit} people={people} />;
    const { forApplication, others } = splitPeopleByApplication(people, applicationId);
    return (
      <>
        <PeopleList emptyText={MESSAGES.emptyForApplication} onEdit={edit} people={forApplication} title={MESSAGES.forApplication} />
        {others.length > 0 ? (
          <PeopleList emptyText="" onEdit={edit} people={others} title={MESSAGES.othersAt(companyName ?? MESSAGES.thisCompany)} />
        ) : null}
      </>
    );
  }

  return (
    <PersonOutreachHost companyId={companyId}>
      <View style={{ gap: spacing.md }} testID="people-section">
        <SectionHeading title={MESSAGES.heading} />
        <LoadingButton onPress={() => setSheet({ person: null })} variant="secondary">
          {MESSAGES.add}
        </LoadingButton>
        {body()}
        <CompanyConnections applicationId={applicationId} companyId={companyId} companyName={companyName} />
        {sheet ? <PersonSheet applicationId={applicationId} companyId={companyId} onClose={() => setSheet(null)} person={sheet.person} /> : null}
      </View>
    </PersonOutreachHost>
  );
}
