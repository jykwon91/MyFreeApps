import { useGetSignedLeaseByIdQuery } from "@mybookkeeper/api-client/store/signedLeasesApi";
import { leaseDocuments } from "@mybookkeeper/api-client/utils/leaseDocuments";
import { LoadingButton, LoadingRegion, Skeleton, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { LEASE_MESSAGES } from "../../constants/leases";
import LeaseOpenableFile from "./LeaseOpenableFile";
import { useOpenLeaseFile } from "./useOpenLeaseFile";

/**
 * One lease's files on the tenant's page, as the website lists them under each linked lease: everything but the rent receipts,
 * which have their own section. It reads the same lease the receipts do, so the page asks the server once.
 */
export default function LeaseDocuments({ leaseId }: { leaseId: string }) {
  const { colors, spacing, fontSize } = useTheme();
  const { data: lease, error, isLoading, refetch } = useGetSignedLeaseByIdQuery(leaseId);
  const { openingId, open } = useOpenLeaseFile(leaseId);
  const mutedText = { fontSize: fontSize.sm, color: colors.mutedForeground };

  if (isLoading) {
    return (
      <LoadingRegion label={LEASE_MESSAGES.loadingDocuments}>
        <Skeleton height={64} width="100%" />
      </LoadingRegion>
    );
  }
  if (!lease) {
    return error ? (
      <View style={{ gap: spacing.xs }}>
        <Text style={mutedText}>{LEASE_MESSAGES.couldntLoadDocuments}</Text>
        <LoadingButton onPress={() => refetch()} variant="ghost">
          {LEASE_MESSAGES.tryAgain}
        </LoadingButton>
      </View>
    ) : null;
  }

  const files = leaseDocuments(lease.attachments);
  if (files.length === 0) return <Text style={mutedText}>{LEASE_MESSAGES.noDocuments}</Text>;

  return (
    <View style={{ gap: spacing.md }}>
      {files.map((file) => (
        <LeaseOpenableFile file={file} isDisabled={openingId !== null} isOpening={openingId === file.id} key={file.id} onOpen={() => void open(file)} />
      ))}
    </View>
  );
}
