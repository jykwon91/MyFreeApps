import { LINKEDIN_CONNECTION_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/linkedInConnectionMessages";
import { useDeleteLinkedInConnectionsMutation, useGetLinkedInSummaryQuery } from "@myjobhunter/api-client/store/linkedinConnectionsApi";
import { formatShortDate } from "@myjobhunter/api-client/utils/formatShortDate";
import { LoadingButton, SectionError, useConfirmedRemoval, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { CONNECTIONS_REMOVE_CACHE_KEY, PHONE_CONNECTIONS_MESSAGES as PHONE } from "../../constants/connections";
import type { ConnectionsCardProps } from "../../types/ConnectionsCardProps";
import ConnectionsFileActions from "./ConnectionsFileActions";
import ConnectionsSkeleton from "./ConnectionsSkeleton";
import ConnectionsSteps from "./ConnectionsSteps";
import { useConnectionsImport } from "./useConnectionsImport";

/**
 * The website's LinkedIn connections section: what is imported, how to get the export, importing or replacing it from a file
 * picked on the phone, and deleting it. Import and delete wait for each other.
 */
export default function ConnectionsCard({ headingRef }: ConnectionsCardProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const summary = useGetLinkedInSummaryQuery(undefined, { refetchOnMountOrArgChange: true, refetchOnFocus: true });
  const [deleteAll, { isLoading: isDeleting }] = useDeleteLinkedInConnectionsMutation({ fixedCacheKey: CONNECTIONS_REMOVE_CACHE_KEY });
  const count = summary.data?.count ?? 0;
  const hasImport = count > 0;
  const importedOn = summary.data?.imported_at ? formatShortDate(summary.data.imported_at) : null;
  const importer = useConnectionsImport({ replacesEarlier: hasImport });
  const removal = useConfirmedRemoval(
    () => deleteAll().unwrap(),
    { removeTitle: MESSAGES.removeTitle, removeBody: MESSAGES.removeBody, remove: MESSAGES.remove, keep: PHONE.keep, removed: MESSAGES.removed, couldntRemove: PHONE.couldntRemove },
  );

  function body() {
    if (!summary.data) {
      if (!summary.isError) return <ConnectionsSkeleton />;
      return <SectionError isRetrying={summary.isFetching} message={MESSAGES.loadFailed} onRetry={() => void summary.refetch()} retryLabel={MESSAGES.retry} retryingLabel={PHONE.retrying} />;
    }
    return (
      <>
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>
          {hasImport && importedOn ? MESSAGES.count(count, importedOn) : MESSAGES.intro}
        </Text>
        {hasImport && importer.skipped ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{MESSAGES.skipped(importer.skipped)}</Text> : null}
        <ConnectionsSteps startsOpen={!hasImport} />
        <ConnectionsFileActions controls={importer} earlier={hasImport ? { count, importedOn } : null} isOtherBusy={isDeleting} />
        {hasImport && importer.step.kind === "idle" ? (
          <LoadingButton disabled={importer.isBusy} isLoading={isDeleting} loadingText={MESSAGES.removing} onPress={removal.confirmRemove} variant="secondary">
            {MESSAGES.remove}
          </LoadingButton>
        ) : null}
      </>
    );
  }

  return (
    <View style={{ gap: spacing.sm, padding: spacing.lg, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card }} testID="connections-card">
      <Text accessibilityRole="header" ref={headingRef} style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{MESSAGES.heading}</Text>
      {body()}
    </View>
  );
}
