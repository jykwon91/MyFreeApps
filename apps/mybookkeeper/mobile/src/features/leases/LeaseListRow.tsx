import type { SignedLeaseSummary } from "@mybookkeeper/api-client/types/lease/signed-lease-summary";
import { router } from "expo-router";
import { useState } from "react";
import { LEASE_MESSAGES } from "../../constants/leases";
import { useCanWrite } from "../workspace/useCanWrite";
import { leaseDatesLine } from "./leaseDisplay";
import LeaseRow from "./LeaseRow";
import LeaseRowActions from "./LeaseRowActions";
import LeaseUploadSheet from "./LeaseUploadSheet";
import { useDeleteLease } from "./useDeleteLease";

/** A row of the lease list: it opens the lease, shows when it was made and signed, and, for someone who can edit, adds files to it or deletes it. */
export default function LeaseListRow({ lease }: { lease: SignedLeaseSummary }) {
  const canWrite = useCanWrite();
  const [isAddingFiles, setIsAddingFiles] = useState(false);
  const { isBusy, askToDelete } = useDeleteLease(lease.id, lease.applicant_id);

  return (
    <>
      <LeaseRow
        datesLine={leaseDatesLine(lease)}
        endsOn={lease.ends_on}
        name={lease.applicant_legal_name ?? LEASE_MESSAGES.unnamedTenant}
        onPress={() => router.push(`/leases/${lease.id}`)}
        startsOn={lease.starts_on}
        status={lease.status}
        trailing={canWrite ? <LeaseRowActions isDeleting={isBusy} onAddFiles={() => setIsAddingFiles(true)} onDelete={() => askToDelete(lease.applicant_legal_name)} tenantName={lease.applicant_legal_name} /> : undefined}
      />
      {isAddingFiles ? <LeaseUploadSheet initialKind={null} leaseId={lease.id} onClose={() => setIsAddingFiles(false)} /> : null}
    </>
  );
}
