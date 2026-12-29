import { useDeleteSignedLeaseMutation, useLazyGetSignedLeaseByIdQuery } from "@mybookkeeper/api-client/store/signedLeasesApi";
import { httpStatus } from "@mybookkeeper/api-client/utils/httpStatus";
import { isCancelledRequest } from "@platform/core/utils/isCancelledRequest";
import { useToast } from "@platform/mobile";
import { useRef, useState } from "react";
import { deleteLeaseTitle, LEASE_MESSAGES } from "../../constants/leases";
import { UPLOAD_MESSAGES } from "../../constants/uploads";
import { askOnce } from "../../lib/askOnce";

/**
 * Asks, then deletes a lease and says how it went. `onDeleted` is where the screen goes once it's gone (a lease page leaves
 * for the list; the list has nowhere to go, and drops the row itself). A lease already gone counts as deleted, and so does one the server
 * deleted but whose answer was lost: the server commits before it answers, so a failed answer is checked against the lease.
 */
export function useDeleteLease(leaseId: string, applicantId: string, onDeleted?: () => void): { isBusy: boolean; askToDelete: (tenantName: string | null) => void } {
  const { showToast } = useToast();
  const [deleteLease] = useDeleteSignedLeaseMutation();
  const [readLease] = useLazyGetSignedLeaseByIdQuery();
  const [isBusy, setIsBusy] = useState(false);
  const asking = useRef(false);

  function finish(): void {
    onDeleted?.();
    showToast(LEASE_MESSAGES.deleted);
  }

  async function checkWhatHappened(): Promise<void> {
    const latest = await readLease(leaseId);
    if (httpStatus(latest.error) === 404) finish();
    else if (latest.isSuccess) showToast(LEASE_MESSAGES.deleteFailed, "error");
    else showToast(LEASE_MESSAGES.deleteUnsure, "error");
  }

  async function confirmed(): Promise<void> {
    setIsBusy(true);
    try {
      await deleteLease({ leaseId, applicantId }).unwrap();
      finish();
    } catch (error) {
      if (isCancelledRequest(error)) return;
      const status = httpStatus(error);
      if (status === 404) finish();
      else if (status === 403) showToast(UPLOAD_MESSAGES.notAllowed, "error");
      else await checkWhatHappened();
    } finally {
      setIsBusy(false);
    }
  }

  return {
    isBusy,
    askToDelete: (tenantName) =>
      askOnce(asking, deleteLeaseTitle(tenantName), LEASE_MESSAGES.deleteLeaseBody, { text: LEASE_MESSAGES.deleteLease, style: "destructive", onPress: () => void confirmed() }),
  };
}
