import { LoadingButton } from "@platform/mobile";
import { router } from "expo-router";
import { deleteLeaseLabel, LEASE_MESSAGES } from "../../constants/leases";
import { useDeleteLease } from "./useDeleteLease";

interface DeleteLeaseButtonProps {
  leaseId: string;
  applicantId: string;
  tenantName: string | null;
}

function leaveDeletedLease(): void {
  if (router.canGoBack()) router.back();
  else router.replace("/leases");
}

export default function DeleteLeaseButton({ leaseId, applicantId, tenantName }: DeleteLeaseButtonProps) {
  const { isBusy, askToDelete } = useDeleteLease(leaseId, applicantId, leaveDeletedLease);

  return (
    <LoadingButton
      accessibilityHint={LEASE_MESSAGES.deleteLeaseHint}
      accessibilityLabel={deleteLeaseLabel(tenantName)}
      isLoading={isBusy}
      loadingText={LEASE_MESSAGES.deleting}
      onPress={() => askToDelete(tenantName)}
      variant="destructive"
    >
      {LEASE_MESSAGES.deleteLease}
    </LoadingButton>
  );
}
