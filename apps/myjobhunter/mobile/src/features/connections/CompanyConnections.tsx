import { LINKEDIN_CONNECTION_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/linkedInConnectionMessages";
import { PERSON_MESSAGES } from "@myjobhunter/api-client/constants/personMessages";
import { useGetLinkedInSummaryQuery, useListCompanyConnectionsQuery } from "@myjobhunter/api-client/store/linkedinConnectionsApi";
import { LoadingButton, SectionError, useTheme } from "@platform/mobile";
import { useState } from "react";
import { Text, View } from "react-native";
import { PHONE_CONNECTIONS_MESSAGES as PHONE } from "../../constants/connections";
import { PHONE_LINKEDIN_MESSAGES } from "../../constants/linkedIn";
import type { CompanyConnectionsProps } from "../../types/CompanyConnectionsProps";
import SectionSkeletonCards from "../applicationDetail/SectionSkeletonCards";
import CompanyConnectionRow from "./CompanyConnectionRow";

/** A large employer can have hundreds; the rest wait behind "Show all", as on the website. */
const FIRST_SHOWN = 10;

/** "People you already know at {company}". Nothing at all without an import or a match, as on the website. */
export default function CompanyConnections({ companyId, companyName, applicationId }: CompanyConnectionsProps) {
  const { colors, spacing, fontSize } = useTheme();
  const summary = useGetLinkedInSummaryQuery();
  const hasImport = (summary.data?.count ?? 0) > 0;
  const list = useListCompanyConnectionsQuery(companyId, { skip: !hasImport });
  const [showAll, setShowAll] = useState(false);

  if (summary.isError && !summary.data) {
    return <SectionError message={MESSAGES.atCompanyFailed} onRetry={() => summary.refetch()} retryLabel={MESSAGES.retry} />;
  }
  if (!hasImport) return null;
  const items = list.currentData?.items;
  if (items && items.length === 0) return null;

  const shown = showAll ? items : items?.slice(0, FIRST_SHOWN);
  const hasListFailed = !items && list.isError && !list.isFetching;

  function body() {
    if (hasListFailed) return <SectionError message={MESSAGES.atCompanyFailed} onRetry={() => list.refetch()} retryLabel={MESSAGES.retry} />;
    if (!shown) return <SectionSkeletonCards label={PHONE.loading} testID="connections-at-company-skeleton" />;
    return shown.map((connection) => (
      <CompanyConnectionRow applicationId={applicationId} companyId={companyId} connection={connection} key={connection.id} />
    ));
  }

  return (
    <View style={{ gap: spacing.sm }} testID="company-connections">
      <Text accessibilityRole="header" style={{ fontSize: fontSize.sm, fontWeight: "600", color: colors.mutedForeground }}>
        {MESSAGES.atCompany(companyName ?? PERSON_MESSAGES.thisCompany)}
      </Text>
      {body()}
      {items && shown && shown.length < items.length ? (
        <LoadingButton accessibilityHint={PHONE_LINKEDIN_MESSAGES.showAllHint} onPress={() => setShowAll(true)} variant="ghost">
          {MESSAGES.showAll(items.length)}
        </LoadingButton>
      ) : null}
    </View>
  );
}
