import { useGetSignedLeaseByIdQuery } from "@mybookkeeper/api-client/store/signedLeasesApi";
import { rentReceipts } from "@mybookkeeper/api-client/utils/rentReceipts";
import { LoadingRegion, Skeleton } from "@platform/mobile";
import { TENANT_RECEIPT_MESSAGES } from "../../constants/tenantReceipts";
import LeaseOpenableFile from "./LeaseOpenableFile";
import { useOpenLeaseFile } from "./useOpenLeaseFile";

/** One lease's rent receipts, each opened the way the lease screen opens a file. */
export default function LeaseReceipts({ leaseId }: { leaseId: string }) {
  const { data: lease, isLoading } = useGetSignedLeaseByIdQuery(leaseId);
  const { openingId, open } = useOpenLeaseFile(leaseId);

  if (isLoading) {
    return (
      <LoadingRegion label={TENANT_RECEIPT_MESSAGES.loading}>
        <Skeleton height={64} width="100%" />
      </LoadingRegion>
    );
  }

  return (
    <>
      {rentReceipts(lease?.attachments).map((file) => (
        <LeaseOpenableFile file={file} isDisabled={openingId !== null} isOpening={openingId === file.id} key={file.id} onOpen={() => void open(file)} />
      ))}
    </>
  );
}
